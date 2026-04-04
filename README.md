This plugin is a work in progress to control waveshare displays that are modified for PWM control of the backlight and wsa mostly developed with the use of ChatGPT.
Details on the display modification can be found at...

https://www.waveshare.com/wiki/10.4HP-CAPQLED

From the FAQ section...
The default state is to support software adjustment, it is recommended to check the <a href="#Linux_Software_Brightness_Adjustment">#Linux Software Brightness Adjustment</a>, or you can also use the PWM to control the backlight in the following steps:<br>
<p>As shown below, first remove the original soldered resistor (shown in the red box), and then connect the lower pad of that resistor (shown in the yellow circle) to the GPIO 18 pin of the Raspberry Pi (Physical Pin 12), then you can use GPIO to control the backlight.<br>
<a href="/wiki/File:10.4HP-CAPQLEDFAQ.png" class="image fancybox"><img alt="10.4HP-CAPQLEDFAQ.png" src="/w/upload/c/c5/10.4HP-CAPQLEDFAQ.png" decoding="async" loading="lazy" width="600" height="610"></a><br>
</p>
<ul><li>gpio -g pwm 18 0</li>
<li>gpio -g mode 18 pwm (Occupied pins are PWM pins)</li>
<li>gpio pwmc 1000</li>
<li>Brightness control:</li>
<li>gpio -g pwm 18 X (X takes values between 0 and 1024, with 0 being the darkest and 1024 being the brightest.)</li></ul>

The daemon needs to be placed in /usr/local/bin and then made executeable by
sudo chmod +x /usr/local/bin/waveshare_pwm_daemon.py
then create the systemd service...
sudo nano /etc/systemd/system/waveshare-pwm.service
After adding the cotents...
sudo systemctl daemon-reexec
sudo systemctl enable waveshare-pwm
sudo systemctl start waveshare-pwm

Final Notes: The Daemon and service must setup and run on all Pi's connected to the waveshare displays.
The plan is autonamous dimming based on the sun but with backup by Kip slders. Hope to expand just like the auto B&G display plugin.
