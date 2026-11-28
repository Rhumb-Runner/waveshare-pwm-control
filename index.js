/*
 * signalk-waveshare-pwm-control
 *
 * Multi-display PWM control with distributed fallback support
 * Dual-compatible subscription API (old + new Signal K versions)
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
        port: display.port || 8765,
      });

      // Prevent hanging sockets every 500ms if a display is unreachable
      client.setTimeout(1500);

      client.on("connect", () => {
        client.write(JSON.stringify(cmd));
      });

      client.on("data", (data) => {
        try {
          resolve(JSON.parse(data.toString()));
        } catch (err) {
          reject(new Error(`Invalid JSON from ${display.id}: ${data.toString()}`));
        }
        client.end();
      });

      client.on("timeout", () => {
        client.destroy();
        reject(new Error(`Connection timeout to ${display.host}:${display.port || 8765}`));
      });

      client.on("error", (err) => {
        client.destroy();
        reject(err);
      });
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

  function subscribeDual(sub, handler) {
    // --- NEW API attempt ---
    try {
      const result = app.subscriptionmanager.subscribe(sub, handler);
      if (typeof result === "function") {
        app.debug("Using NEW subscription API");
        return result;
      }
    } catch (e) {}

    // --- LEGACY API ---
    const localUnsubscribes = [];

    app.subscriptionmanager.subscribe(
      sub,
      localUnsubscribes,
      (err) => {
        app.debug(`Subscription error: ${err}`);
      },
      handler
    );

    app.debug("Using LEGACY subscription API");

    return () => {
      localUnsubscribes.forEach((f) => {
        try {
          if (typeof f === "function") f();
        } catch (e) {}
      });
    };
  }

  plugin.start = function (options) {
    app.debug("PWM plugin starting");

    if (!options || !Array.isArray(options.displays) || options.displays.length === 0) {
      app.setPluginError("No displays configured");
      return;
    }
    // Initialize each display
    options.displays.forEach((display) => {
      if (!display.id || !display.host) {
        app.error(`Skipping invalid display config: ${JSON.stringify(display)}`);
        return;
      }

      const cleanId = display.id.trim();

      send(display, {
        cmd: "config",
        gamma: display.gamma,
        minBrightness: display.minBrightness,
        debug: options.debug || false,
      }).catch((err) => {
        if (options.debug) {
          app.debug(`Initial config failed for ${cleanId} (${display.host}): ${err.message}`);
        }
      });

      const timer = setInterval(async () => {
        try {
          const res = await send(display, { cmd: "get" });

          if (res && typeof res.value !== "undefined") {
            publish(cleanId, res.value);
          } else if (options.debug) {
            app.debug(`Display ${cleanId} returned unexpected payload: ${JSON.stringify(res)}`);
          }
        } catch (e) {
          if (options.debug) {
            app.debug(`Display ${cleanId} (${display.host}:${display.port || 8765}) unreachable: ${e.message}`);
          }
        }
      }, 1000); // 1000ms polling prevents overlapping timeouts on Wi-Fi links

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
      if (!delta.updates) return;

      delta.updates.forEach((update) => {
        if (!update.values) return;

        update.values.forEach((v) => {
          // Per-display brightness control (supports letters, numbers, underscores, and hyphens)
          const match = v.path.match(
            /environment\.display\.([A-Za-z0-9_-]+)\.backlightLevel/
          );

          if (match) {
            const id = match[1];
            const display = options.displays.find((d) => d.id && d.id.trim() === id);

            if (display) {
              send(display, { cmd: "set", value: v.value }).catch((err) => {
                if (options.debug) {
                  app.debug(`Failed to set brightness on ${id}: ${err.message}`);
                }
              });
            }
          }

          // Global sun control
          if (v.path === "environment.sun") {
            options.displays.forEach((display) => {
              if (!display.sun) return;

              const target = display.sun[v.value];
              if (typeof target !== "undefined") {
                send(display, { cmd: "set", value: target }).catch((err) => {
                  if (options.debug) {
                    app.debug(`Failed sun update on ${display.id}: ${err.message}`);
                  }
                });
              }
            });
          }
        });
      });
    });

    app.setPluginStatus(`Monitoring ${options.displays.length} display(s)`);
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
            id: { type: "string", title: "Display ID (alphanumeric, e.g. d1, nav)" },
            host: { type: "string", title: "IP Address" },
            port: { type: "number", default: 8765 },
            gamma: { type: "number", default: 2.2 },
            minBrightness: { type: "number", default: 5 },
            sun: {
              type: "object",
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
