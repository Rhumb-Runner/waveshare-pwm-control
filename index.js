/*
 * signalk-waveshare-pwm-control
 *
 * Multi-display PWM control with distributed fallback support
 * Dual-compatible subscription API (old + new Signal K versions)
 * Written with the help of ChatGPT
 */

const net = require("net");

module.exports = function (app) {
  const plugin = {};

  let timers = [];
  let unsubscribe = null;

  function send(display, cmd) {
    return new Promise((resolve, reject) => {
      const client = net.createConnection({
        host: display.host,
        port: display.port,
      });

      client.on("connect", () => {
        client.write(JSON.stringify(cmd));
      });

      client.on("data", (data) => {
        try {
          resolve(JSON.parse(data.toString()));
        } catch {
          resolve({});
        }
        client.end();
      });

      client.on("error", reject);
    });
  }

  function publish(id, value) {
    app.handleMessage(plugin.id, {
      updates: [
        {
          values: [
            {
              path: `environment.display.${id}.currentBacklightLevel`,
              value,
            },
          ],
        },
      ],
    });
  }

  /**
   * Dual-compatible subscription wrapper
   */
  function subscribeDual(sub, handler) {
    try {
      // Try NEW API first
      const result = app.subscriptionmanager.subscribe(sub, handler);

      if (typeof result === "function") {
        app.debug("Using NEW subscription API");
        return result;
      }
    } catch (e) {
      // fall through to old API
    }

    // Fallback to OLD API
    app.debug("Using LEGACY subscription API");

    const localUnsubscribes = [];

    app.subscriptionmanager.subscribe(
      sub,
      localUnsubscribes,
      handler
    );

    return () => {
      localUnsubscribes.forEach((f) => {
        try {
          f();
        } catch (e) {}
      });
    };
  }

  plugin.start = function (options) {
    app.debug("PWM plugin starting");

    // Initialize each display
    options.displays.forEach((display) => {
      send(display, {
        cmd: "config",
        gamma: display.gamma,
        minBrightness: display.minBrightness,
        debug: options.debug || false,
      }).catch(() => {});

      const timer = setInterval(async () => {
        try {
          const res = await send(display, { cmd: "get" });

          if (res && typeof res.value !== "undefined") {
            publish(display.id, res.value);
          }
        } catch (e) {
          if (options.debug) {
            app.debug(`Display ${display.id} unreachable`);
          }
        }
      }, 500);

      timers.push(timer);
    });

    // -----------------------------
    // Subscription (dual-compatible)
    // -----------------------------
    const sub = {
      context: "vessels.self",
      subscribe: [
        { path: "environment.display.*.backlightLevel" },
        { path: "environment.sun" },
      ],
    };

    unsubscribe = subscribeDual(sub, (delta) => {
      delta.updates.forEach((update) => {
        update.values.forEach((v) => {
          // Per-display brightness control
          const match = v.path.match(
            /environment\.display\.(\w+)\.backlightLevel/
          );

          if (match) {
            const id = match[1];
            const display = options.displays.find((d) => d.id === id);

            if (display) {
              send(display, { cmd: "set", value: v.value }).catch(() => {});
            }
          }

          // Global sun control
          if (v.path === "environment.sun") {
            options.displays.forEach((display) => {
              if (!display.sun) return;

              const target = display.sun[v.value];
              if (typeof target !== "undefined") {
                send(display, { cmd: "set", value: target }).catch(() => {});
              }
            });
          }
        });
      });
    });
  };

  plugin.stop = function () {
    timers.forEach(clearInterval);
    timers = [];

    if (typeof unsubscribe === "function") {
      unsubscribe();
      unsubscribe = null;
    }
  };

  plugin.id = "signalk-waveshare-pwm-control";
  plugin.name = "Waveshare PWM Multi Display Control";
  plugin.description =
    "Distributed PWM backlight control with fallback (dual API compatible)";

  plugin.schema = {
    type: "object",
    properties: {
      debug: {
        type: "boolean",
        title: "Enable Debug Logging",
        default: false,
      },
      displays: {
        type: "array",
        title: "Displays",
        items: {
          type: "object",
          properties: {
            id: { type: "string", title: "Display ID (max 3 chars)" },
            host: { type: "string", title: "IP Address" },
            port: { type: "number", default: 8765 },
            gamma: { type: "number", default: 2.2 },
            minBrightness: { type: "number", default: 5 },
            sun: {
              type: "object",
              //nauticalDawn, dawn, sunrise, day, sunset, dusk, nauticalDusk or night
              properties: {
                nauticalDawn: { type: "number", default: 50 },
                dawn: { type: "number", default: 70 },
                sunrise: { type: "number", default: 80 },
                day: { type: "number", default: 90 },
                sunset: { type: "number", default: 80 },
                dusk: { type: "number", default: 70 },
                nauticalDusk: { type: "number", default: 50 },
                night: { type: "number", default: 20 },
              },
            },
          },
        },
      },
    },
  };

  return plugin;
};
/*
 * signalk-waveshare-pwm-control
 *
 * Multi-display PWM control with distributed fallback support
 * Dual-compatible subscription API (old + new Signal K versions)
 * Written with the help of ChatGPT
 */

const net = require("net");

module.exports = function (app) {
  const plugin = {};

  let timers = [];
  let unsubscribe = null;

  function send(display, cmd) {
    return new Promise((resolve, reject) => {
      const client = net.createConnection({
        host: display.host,
        port: display.port,
      });

      client.on("connect", () => {
        client.write(JSON.stringify(cmd));
      });

      client.on("data", (data) => {
        try {
          resolve(JSON.parse(data.toString()));
        } catch {
          resolve({});
        }
        client.end();
      });

      client.on("error", reject);
    });
  }

  function publish(id, value) {
    app.handleMessage(plugin.id, {
      updates: [
        {
          values: [
            {
              path: `environment.display.${id}.currentBacklightLevel`,
              value,
            },
          ],
        },
      ],
    });
  }

  /**
   * Dual-compatible subscription wrapper
   */
  function subscribeDual(sub, handler) {
    try {
      // Try NEW API first
      const result = app.subscriptionmanager.subscribe(sub, handler);

      if (typeof result === "function") {
        app.debug("Using NEW subscription API");
        return result;
      }
    } catch (e) {
      // fall through to old API
    }

    // Fallback to OLD API
    app.debug("Using LEGACY subscription API");

    const localUnsubscribes = [];

    app.subscriptionmanager.subscribe(
      sub,
      localUnsubscribes,
      handler
    );

    return () => {
      localUnsubscribes.forEach((f) => {
        try {
          f();
        } catch (e) {}
      });
    };
  }

  plugin.start = function (options) {
    app.debug("PWM plugin starting");

    // Initialize each display
    options.displays.forEach((display) => {
      send(display, {
        cmd: "config",
        gamma: display.gamma,
        minBrightness: display.minBrightness,
        debug: options.debug || false,
      }).catch(() => {});

      const timer = setInterval(async () => {
        try {
          const res = await send(display, { cmd: "get" });

          if (res && typeof res.value !== "undefined") {
            publish(display.id, res.value);
          }
        } catch (e) {
          if (options.debug) {
            app.debug(`Display ${display.id} unreachable`);
          }
        }
      }, 500);

      timers.push(timer);
    });

    // -----------------------------
    // Subscription (dual-compatible)
    // -----------------------------
    const sub = {
      context: "vessels.self",
      subscribe: [
        { path: "environment.display.*.backlightLevel" },
        { path: "environment.sun" },
      ],
    };

    unsubscribe = subscribeDual(sub, (delta) => {
      delta.updates.forEach((update) => {
        update.values.forEach((v) => {
          // Per-display brightness control
          const match = v.path.match(
            /environment\.display\.(\w+)\.backlightLevel/
          );

          if (match) {
            const id = match[1];
            const display = options.displays.find((d) => d.id === id);

            if (display) {
              send(display, { cmd: "set", value: v.value }).catch(() => {});
            }
          }

          // Global sun control
          if (v.path === "environment.sun") {
            options.displays.forEach((display) => {
              if (!display.sun) return;

              const target = display.sun[v.value];
              if (typeof target !== "undefined") {
                send(display, { cmd: "set", value: target }).catch(() => {});
              }
            });
          }
        });
      });
    });
  };

  plugin.stop = function () {
    timers.forEach(clearInterval);
    timers = [];

    if (typeof unsubscribe === "function") {
      unsubscribe();
      unsubscribe = null;
    }
  };

  plugin.id = "signalk-waveshare-pwm-control";
  plugin.name = "Waveshare PWM Multi Display Control";
  plugin.description =
    "Distributed PWM backlight control with fallback (dual API compatible)";

  plugin.schema = {
    type: "object",
    properties: {
      debug: {
        type: "boolean",
        title: "Enable Debug Logging",
        default: false,
      },
      displays: {
        type: "array",
        title: "Displays",
        items: {
          type: "object",
          properties: {
            id: { type: "string", title: "Display ID (max 3 chars)" },
            host: { type: "string", title: "IP Address" },
            port: { type: "number", default: 8765 },
            gamma: { type: "number", default: 2.2 },
            minBrightness: { type: "number", default: 5 },
            sun: {
              type: "object",
              properties: {
                day: { type: "number", default: 90 },
                night: { type: "number", default: 20 },
                twilight: { type: "number", default: 50 },
              },
            },
          },
        },
      },
    },
  };

  return plugin;
};
