This plugin is a work in progress to control waveshare displays that are modified for PWM control of the backlight and was mostly developed with the use of ChatGPT.<br>
<br>
Details on the display modification can be found at...<br>
<br>
https://www.waveshare.com/wiki/10.4HP-CAPQLED</a>
<br>
From the FAQ section...<br>
The default state is to support software adjustment, it is recommended to check the <a href="#Linux_Software_Brightness_Adjustment">#Linux Software Brightness Adjustment</a>, or you can also use the PWM to control the backlight in the following steps:<br>
<p>As shown below, first remove the original soldered resistor (shown in the red box), and then connect the lower pad of that resistor (shown in the yellow circle) to the GPIO 18 pin of the Raspberry Pi (Physical Pin 12), then you can use GPIO to control the backlight.<br>
<br> 
  <img width="600" height="610" alt="image" src="https://github.com/user-attachments/assets/f90eb62c-4104-40f0-9071-a357c540cb72" />
<br>
The daemon needs to be placed in /usr/local/bin and then made executable by<br>
sudo chmod +x /usr/local/bin/waveshare_pwm_daemon.py<br>
then create the systemd service...<br>
sudo nano /etc/systemd/system/waveshare-pwm.service<br>
After adding the contents...<br>
sudo systemctl daemon-reexec<br>
sudo systemctl enable waveshare-pwm<br>
sudo systemctl start waveshare-pwm<br>
<br>
Final Notes: The Daemon and service must setup and run on all Pi's connected to the waveshare displays.<br>
The plan is autonomous dimming based on the sun but with backup by Kip sliders. Hope to expand just like the auto B&G display plugin.
