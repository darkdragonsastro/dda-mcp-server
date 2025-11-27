#!/usr/bin/env node

import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { discoverDevices } from "./discovery.js";
import { discoverAlpacaDevices } from "./alpaca-discovery.js";
import { registerAlpacaTools } from "./alpaca-tools.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const server = new McpServer({
  name: "dda-mcp-server",
  version: "1.0.4",
});

// Register OpenAPI spec resources
server.resource(
  "alpaca-device-api",
  "openapi://alpaca/device",
  {
    description: "ASCOM Alpaca Device API v1 OpenAPI specification. Use this to understand all available Alpaca device endpoints for telescopes, cameras, focusers, filter wheels, domes, rotators, switches, safety monitors, cover calibrators, and observing conditions.",
    mimeType: "application/x-yaml",
  },
  async () => {
    const specPath = join(__dirname, "..", "docs", "AlpacaDeviceAPI_v1.yaml");
    const content = readFileSync(specPath, "utf-8");
    return {
      contents: [
        {
          uri: "openapi://alpaca/device",
          mimeType: "application/x-yaml",
          text: content,
        },
      ],
    };
  }
);

server.resource(
  "alpaca-management-api",
  "openapi://alpaca/management",
  {
    description: "ASCOM Alpaca Management API v1 OpenAPI specification. Use this to understand server discovery, configuration, and management endpoints.",
    mimeType: "application/x-yaml",
  },
  async () => {
    const specPath = join(__dirname, "..", "docs", "AlpacaManagementAPI_v1.yaml");
    const content = readFileSync(specPath, "utf-8");
    return {
      contents: [
        {
          uri: "openapi://alpaca/management",
          mimeType: "application/x-yaml",
          text: content,
        },
      ],
    };
  }
);

server.tool(
  "discover_devices",
  "Discover Dark Dragons Astronomy devices on the local network via UDP broadcast",
  {
    timeout: z
      .number()
      .optional()
      .describe("Discovery timeout in milliseconds (default: 5000)"),
  },
  async ({ timeout }) => {
    const devices = await discoverDevices(timeout ?? 5000);

    if (devices.length === 0) {
      return {
        content: [
          {
            type: "text",
            text: "No Dark Dragons Astronomy devices found on the network.",
          },
        ],
      };
    }

    const deviceList = devices
      .map(
        (d) =>
          `- ${d.deviceType} "${d.deviceName}" (${d.serialNumber}) at ${d.ip}`
      )
      .join("\n");

    return {
      content: [
        {
          type: "text",
          text: `Found ${devices.length} device(s):\n${deviceList}`,
        },
      ],
    };
  }
);

server.tool(
  "discover_alpaca_devices",
  "Discover ASCOM Alpaca devices on the local network via UDP broadcast. Returns all Alpaca-compatible astronomy equipment including telescopes, cameras, focusers, filter wheels, and more.",
  {
    timeout: z
      .number()
      .optional()
      .describe("Discovery timeout in milliseconds (default: 5000)"),
  },
  async ({ timeout }) => {
    const servers = await discoverAlpacaDevices(timeout ?? 5000);

    if (servers.length === 0) {
      return {
        content: [
          {
            type: "text",
            text: "No ASCOM Alpaca devices found on the network.",
          },
        ],
      };
    }

    const serverList = servers
      .map((s) => {
        const deviceList =
          s.devices.length > 0
            ? s.devices
                .map(
                  (d) =>
                    `    - ${d.deviceType}/${d.deviceNumber}: ${d.deviceName}`
                )
                .join("\n")
            : "    (no devices)";

        return `- ${s.serverName} (${s.manufacturer}) at ${s.ip}:${s.port}\n  Version: ${s.manufacturerVersion}\n  Devices:\n${deviceList}`;
      })
      .join("\n\n");

    const totalDevices = servers.reduce(
      (sum, s) => sum + s.devices.length,
      0
    );

    return {
      content: [
        {
          type: "text",
          text: `Found ${servers.length} Alpaca server(s) with ${totalDevices} device(s):\n\n${serverList}`,
        },
      ],
    };
  }
);

server.tool(
  "get_device_status",
  "Get the current status of a Dark Dragons Astronomy device. Response varies by device type.",
  {
    ip: z.string().describe("IP address of the device"),
  },
  async ({ ip }) => {
    try {
      const response = await fetch(`http://${ip}/status`);

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to get status from device at ${ip}: HTTP ${response.status}`,
            },
          ],
          isError: true,
        };
      }

      const status = await response.json();

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(status, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to device at ${ip}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

server.tool(
  "open_roof",
  "Open the observatory roof on a DragonLAIR device",
  {
    ip: z.string().describe("IP address of the DragonLAIR device"),
  },
  async ({ ip }) => {
    try {
      const response = await fetch(`http://${ip}/indi/roof/open`, {
        method: "POST",
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        return {
          content: [
            {
              type: "text",
              text: `Failed to open roof: HTTP ${response.status}${error.status ? ` - ${error.status}` : ""}`,
            },
          ],
          isError: true,
        };
      }

      const result = await response.json();
      return {
        content: [
          {
            type: "text",
            text: `Roof opening command sent successfully. Status: ${result.status}`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to device at ${ip}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

server.tool(
  "close_roof",
  "Close the observatory roof on a DragonLAIR device",
  {
    ip: z.string().describe("IP address of the DragonLAIR device"),
  },
  async ({ ip }) => {
    try {
      const response = await fetch(`http://${ip}/indi/roof/close`, {
        method: "POST",
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        return {
          content: [
            {
              type: "text",
              text: `Failed to close roof: HTTP ${response.status}${error.status ? ` - ${error.status}` : ""}`,
            },
          ],
          isError: true,
        };
      }

      const result = await response.json();
      return {
        content: [
          {
            type: "text",
            text: `Roof closing command sent successfully. Status: ${result.status}`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to device at ${ip}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

server.tool(
  "abort_roof",
  "Abort the current roof operation on a DragonLAIR device",
  {
    ip: z.string().describe("IP address of the DragonLAIR device"),
  },
  async ({ ip }) => {
    try {
      const response = await fetch(`http://${ip}/indi/roof/abort`, {
        method: "POST",
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        return {
          content: [
            {
              type: "text",
              text: `Failed to abort roof operation: HTTP ${response.status}${error.status ? ` - ${error.status}` : ""}`,
            },
          ],
          isError: true,
        };
      }

      const result = await response.json();
      return {
        content: [
          {
            type: "text",
            text: `Roof operation aborted. Status: ${result.status}`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to device at ${ip}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

server.tool(
  "get_mount_sensors",
  "Get the status of mount sensors connected to a DragonLAIR device. Mount sensors detect if the telescope mount is in a safe position for roof movement.",
  {
    ip: z.string().describe("IP address of the DragonLAIR device"),
  },
  async ({ ip }) => {
    try {
      const response = await fetch(`http://${ip}/api/mount_sensors`);

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to get mount sensors from device at ${ip}: HTTP ${response.status}`,
            },
          ],
          isError: true,
        };
      }

      const data = await response.json();

      if (!data.sensors || data.sensors.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: "No mount sensors configured on this device.",
            },
          ],
        };
      }

      const sensorList = data.sensors
        .map((s: { name: string; serialNumber: string; ipAddress: string; enabled: boolean; isSafeToMove: boolean; pitch: number; roll: number; lastUpdate: number }) => {
          const status = s.enabled
            ? s.isSafeToMove
              ? "SAFE"
              : "UNSAFE"
            : "DISABLED";
          return `- ${s.name} (${s.serialNumber}): ${status} | Pitch: ${s.pitch.toFixed(1)}° | Roll: ${s.roll.toFixed(1)}°`;
        })
        .join("\n");

      return {
        content: [
          {
            type: "text",
            text: `Mount Sensors:\n${sensorList}`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to device at ${ip}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

server.tool(
  "get_device_settings",
  "Get the current settings of a DragonLAIR device including safety configuration, location, and motor settings.",
  {
    ip: z.string().describe("IP address of the DragonLAIR device"),
  },
  async ({ ip }) => {
    try {
      const response = await fetch(`http://${ip}/api/settings`);

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to get settings from device at ${ip}: HTTP ${response.status}`,
            },
          ],
          isError: true,
        };
      }

      const settings = await response.json();

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(settings, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to device at ${ip}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

server.tool(
  "get_mount_sensor_status",
  "Get the status of a standalone Mount Sensor device. Returns pitch, roll, and whether the mount is in a safe position for roof movement.",
  {
    ip: z.string().describe("IP address of the Mount Sensor device"),
  },
  async ({ ip }) => {
    try {
      const response = await fetch(`http://${ip}/status`);

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to get status from mount sensor at ${ip}: HTTP ${response.status}`,
            },
          ],
          isError: true,
        };
      }

      const status = (await response.json()) as {
        name: string;
        serialNumber: string;
        version: string;
        isSafeToMove: boolean;
        pitch: number;
        roll: number;
      };

      const safetyStatus = status.isSafeToMove ? "SAFE" : "UNSAFE";

      return {
        content: [
          {
            type: "text",
            text: `Mount Sensor: ${status.name} (${status.serialNumber})
Firmware: ${status.version}
Status: ${safetyStatus}
Pitch: ${status.pitch.toFixed(2)}°
Roll: ${status.roll.toFixed(2)}°`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to mount sensor at ${ip}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

server.tool(
  "locate_device",
  "Make a Dark Dragons Astronomy device beep/flash to help locate it physically. Works with DragonLAIR and Mount Sensor devices.",
  {
    ip: z.string().describe("IP address of the device"),
  },
  async ({ ip }) => {
    try {
      // Try DragonLAIR endpoint first
      let response = await fetch(`http://${ip}/indi/locate`, {
        method: "POST",
      });

      if (!response.ok) {
        // Try Draco endpoint as fallback
        response = await fetch(`http://${ip}/locate`, {
          method: "POST",
        });
      }

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to locate device at ${ip}: HTTP ${response.status}`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `Locate command sent to device at ${ip}. The device should beep or flash.`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to device at ${ip}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

server.tool(
  "get_flat_panel_status",
  "Get the status of a DragonLIGHT flat panel controller. Returns whether the light is on, brightness level, and device info.",
  {
    ip: z.string().describe("IP address of the DragonLIGHT device"),
  },
  async ({ ip }) => {
    try {
      const response = await fetch(`http://${ip}/indi/status`);

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to get status from flat panel at ${ip}: HTTP ${response.status}`,
            },
          ],
          isError: true,
        };
      }

      const status = (await response.json()) as {
        name: string;
        serialNumber: string;
        version: string;
        isOn: boolean;
        brightness: number;
      };

      const lightStatus = status.isOn ? "ON" : "OFF";
      const brightnessPercent = Math.round((status.brightness / 255) * 100);

      return {
        content: [
          {
            type: "text",
            text: `Flat Panel: ${status.name} (${status.serialNumber})
Firmware: ${status.version}
Light: ${lightStatus}
Brightness: ${status.brightness}/255 (${brightnessPercent}%)`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to flat panel at ${ip}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

server.tool(
  "turn_on_flat_panel",
  "Turn on a DragonLIGHT flat panel light",
  {
    ip: z.string().describe("IP address of the DragonLIGHT device"),
  },
  async ({ ip }) => {
    try {
      const response = await fetch(`http://${ip}/indi/turnon`, {
        method: "POST",
      });

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to turn on flat panel at ${ip}: HTTP ${response.status}`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `Flat panel light turned ON.`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to flat panel at ${ip}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

server.tool(
  "turn_off_flat_panel",
  "Turn off a DragonLIGHT flat panel light",
  {
    ip: z.string().describe("IP address of the DragonLIGHT device"),
  },
  async ({ ip }) => {
    try {
      const response = await fetch(`http://${ip}/indi/turnoff`, {
        method: "POST",
      });

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to turn off flat panel at ${ip}: HTTP ${response.status}`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `Flat panel light turned OFF.`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to flat panel at ${ip}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

server.tool(
  "set_flat_panel_brightness",
  "Set the brightness of a DragonLIGHT flat panel light",
  {
    ip: z.string().describe("IP address of the DragonLIGHT device"),
    brightness: z
      .number()
      .min(0)
      .max(255)
      .describe("Brightness level (0-255)"),
  },
  async ({ ip, brightness }) => {
    try {
      const response = await fetch(`http://${ip}/indi/brightness`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ brightness }),
      });

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to set brightness on flat panel at ${ip}: HTTP ${response.status}`,
            },
          ],
          isError: true,
        };
      }

      const brightnessPercent = Math.round((brightness / 255) * 100);

      return {
        content: [
          {
            type: "text",
            text: `Flat panel brightness set to ${brightness}/255 (${brightnessPercent}%).`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to flat panel at ${ip}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// Register all ASCOM Alpaca tools
registerAlpacaTools(server);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("DDA MCP Server running on stdio");
}

main().catch(console.error);
