#!/usr/bin/env python3
"""
waveshare_pwm_daemon.py

Features:
- Hardware PWM via pigpio
- TCP control
- Smooth fades
- Gamma correction
- Distributed fallback (Signal K watchdog)

Developed with assistance from ChatGPT.
"""

import socket
import os
import json
import time
import threading
import pigpio
import math

GPIO_PIN = 18
PWM_FREQ = 10000
PWM_RANGE = 1024

DEFAULT_BRIGHTNESS = 80

MIN_FADE = 1.0
MAX_FADE = 3.0
UPDATE_RATE = 30.0

GAMMA = 2.2
MIN_BRIGHTNESS = 5
DEBUG = False

TCP_PORT = 8765
BIND_ADDRESS = "0.0.0.0"

# Fallback config
SIGNALK_SERVER = "10.42.0.1"
SIGNALK_PORT = 80
HEARTBEAT_INTERVAL = 2
TIMEOUT = 6  # seconds before fallback

FALLBACK_MODE = "hold"  # "hold" or "dim"
FALLBACK_BRIGHTNESS = 40

def log(msg):
    if DEBUG:
        print("[PWM]", msg)

class PWMDaemon:
    def __init__(self):
        self.pi = pigpio.pi()
        if not self.pi.connected:
            raise RuntimeError("pigpiod not running")

        self.current_percent = DEFAULT_BRIGHTNESS
        self.target_percent = DEFAULT_BRIGHTNESS

        self.last_command_time = time.time()
        self.in_fallback = False

        self.lock = threading.Lock()

        self.pi.set_PWM_frequency(GPIO_PIN, PWM_FREQ)
        self.pi.set_PWM_range(GPIO_PIN, PWM_RANGE)

        self.apply_pwm(self.current_percent)

        threading.Thread(target=self.fade_loop, daemon=True).start()
        threading.Thread(target=self.watchdog_loop, daemon=True).start()

    def gamma_correct(self, percent):
        if percent <= 0:
            return 0
        return int(math.pow(percent / 100.0, GAMMA) * PWM_RANGE)

    def apply_pwm(self, percent):
        if percent > 0:
            percent = max(percent, MIN_BRIGHTNESS)

        pwm = self.gamma_correct(percent)
        self.pi.set_PWM_dutycycle(GPIO_PIN, pwm)

    def set_target(self, percent):
        percent = max(0, min(100, percent))

        with self.lock:
            self.last_command_time = time.time()
            self.in_fallback = False

            self.start_percent = self.current_percent
            self.target_percent = percent

            delta = abs(percent - self.current_percent)
            duration = max(MIN_FADE, MAX_FADE * (delta / 100.0))

            self.fade_steps = int(duration * UPDATE_RATE)
            self.step = 0

    def ease(self, t):
        return 0.5 * (1 - math.cos(math.pi * t))

    def fade_loop(self):
        while True:
            time.sleep(1.0 / UPDATE_RATE)

            with self.lock:
                if self.current_percent == self.target_percent:
                    continue

                t = self.step / self.fade_steps if self.fade_steps else 1
                eased = self.ease(t)

                self.current_percent = (
                    self.start_percent +
                    (self.target_percent - self.start_percent) * eased
                )

                self.step += 1
                if self.step >= self.fade_steps:
                    self.current_percent = self.target_percent

                self.apply_pwm(self.current_percent)

    def watchdog_loop(self):
        while True:
            time.sleep(HEARTBEAT_INTERVAL)

            try:
                socket.create_connection((SIGNALK_SERVER, SIGNALK_PORT), 1).close()
                alive = True
            except:
                alive = False

            if not alive and (time.time() - self.last_command_time) > TIMEOUT:
                if not self.in_fallback:
                    log("Entering fallback mode")
                    self.in_fallback = True

                    if FALLBACK_MODE == "dim":
                        self.set_target(FALLBACK_BRIGHTNESS)

    def handle(self, conn):
        try:
            msg = json.loads(conn.recv(1024).decode())

            if msg["cmd"] == "set":
                self.set_target(msg["value"])
                conn.send(b'{"ok":true}')

            elif msg["cmd"] == "get":
                conn.send(json.dumps({
                    "value": self.current_percent
                }).encode())

            elif msg["cmd"] == "config":
                global GAMMA, MIN_BRIGHTNESS, DEBUG
                GAMMA = msg.get("gamma", GAMMA)
                MIN_BRIGHTNESS = msg.get("minBrightness", MIN_BRIGHTNESS)
                DEBUG = msg.get("debug", DEBUG)
                conn.send(b'{"ok":true}')

        except Exception as e:
            conn.send(json.dumps({"error": str(e)}).encode())
        finally:
            conn.close()

    def tcp_server(self):
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.bind((BIND_ADDRESS, TCP_PORT))
        s.listen(5)

        while True:
            conn, _ = s.accept()
            threading.Thread(target=self.handle, args=(conn,), daemon=True).start()

    def run(self):
        threading.Thread(target=self.tcp_server, daemon=True).start()

        while True:
            time.sleep(1)


if __name__ == "__main__":
    PWMDaemon().run()
