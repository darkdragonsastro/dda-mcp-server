/**
 * ASCOM Alpaca MCP Tools
 *
 * MCP tool definitions for interacting with ASCOM Alpaca devices.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { AlpacaClient } from "./alpaca-client.js";

// Helper to format degrees as DMS
function formatDMS(degrees: number, isRA: boolean = false): string {
  const abs = Math.abs(degrees);
  const d = Math.floor(abs);
  const m = Math.floor((abs - d) * 60);
  const s = ((abs - d) * 60 - m) * 60;

  if (isRA) {
    // Convert degrees to hours for RA
    const hours = degrees / 15;
    const h = Math.floor(hours);
    const min = Math.floor((hours - h) * 60);
    const sec = ((hours - h) * 60 - min) * 60;
    return `${h}h ${min}m ${sec.toFixed(1)}s`;
  }

  const sign = degrees < 0 ? "-" : "+";
  return `${sign}${d}° ${m}' ${s.toFixed(1)}"`;
}

// Helper to format shutter status
function formatShutterStatus(status: number): string {
  const states = ["Open", "Closed", "Opening", "Closing", "Error"];
  return states[status] ?? "Unknown";
}

// Helper to format camera state
function formatCameraState(state: number): string {
  const states = ["Idle", "Waiting", "Exposing", "Reading", "Download", "Error"];
  return states[state] ?? "Unknown";
}

// Helper to format cover state
function formatCoverState(state: number): string {
  const states = [
    "Not Present",
    "Closed",
    "Moving",
    "Open",
    "Unknown",
    "Error",
  ];
  return states[state] ?? "Unknown";
}

// Helper to format calibrator state
function formatCalibratorState(state: number): string {
  const states = [
    "Not Present",
    "Off",
    "Not Ready",
    "Ready",
    "Unknown",
    "Error",
  ];
  return states[state] ?? "Unknown";
}

export function registerAlpacaTools(server: McpServer): void {
  // ============================================
  // Telescope Tools
  // ============================================

  server.tool(
    "alpaca_telescope_status",
    "Get the status of an ASCOM Alpaca telescope including position, tracking state, and slewing status. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);

        const [
          connected,
          name,
          ra,
          dec,
          alt,
          az,
          tracking,
          atHome,
          atPark,
          slewing,
        ] = await Promise.all([
          client.getConnected("telescope", device_number),
          client.getName("telescope", device_number),
          client.getTelescopeRightAscension(device_number).catch(() => null),
          client.getTelescopeDeclination(device_number).catch(() => null),
          client.getTelescopeAltitude(device_number).catch(() => null),
          client.getTelescopeAzimuth(device_number).catch(() => null),
          client.getTelescopeTracking(device_number).catch(() => null),
          client.getTelescopeAtHome(device_number).catch(() => null),
          client.getTelescopeAtPark(device_number).catch(() => null),
          client.getTelescopeSlewing(device_number).catch(() => null),
        ]);

        let status = `Telescope: ${name}\n`;
        status += `Connected: ${connected ? "Yes" : "No"}\n`;

        if (connected) {
          if (ra !== null && dec !== null) {
            status += `RA: ${formatDMS(ra * 15, true)} (${ra.toFixed(4)}h)\n`;
            status += `Dec: ${formatDMS(dec)} (${dec.toFixed(4)}°)\n`;
          }
          if (alt !== null && az !== null) {
            status += `Alt: ${alt.toFixed(2)}°\n`;
            status += `Az: ${az.toFixed(2)}°\n`;
          }
          if (tracking !== null) status += `Tracking: ${tracking ? "On" : "Off"}\n`;
          if (atHome !== null) status += `At Home: ${atHome ? "Yes" : "No"}\n`;
          if (atPark !== null) status += `At Park: ${atPark ? "Yes" : "No"}\n`;
          if (slewing !== null) status += `Slewing: ${slewing ? "Yes" : "No"}`;
        }

        return { content: [{ type: "text", text: status }] };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_telescope_slew",
    "Slew an ASCOM Alpaca telescope to coordinates (RA/Dec or Alt/Az). Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      ra: z
        .number()
        .optional()
        .describe("Right Ascension in hours (0-24)"),
      dec: z
        .number()
        .optional()
        .describe("Declination in degrees (-90 to +90)"),
      altitude: z
        .number()
        .optional()
        .describe("Altitude in degrees (0-90)"),
      azimuth: z
        .number()
        .optional()
        .describe("Azimuth in degrees (0-360)"),
    },
    async ({ ip, port, device_number, ra, dec, altitude, azimuth }) => {
      try {
        const client = new AlpacaClient(ip, port);

        if (ra !== undefined && dec !== undefined) {
          await client.telescopeSlewToCoordinatesAsync(device_number, ra, dec);
          return {
            content: [
              {
                type: "text",
                text: `Slewing telescope to RA: ${formatDMS(ra * 15, true)}, Dec: ${formatDMS(dec)}`,
              },
            ],
          };
        } else if (altitude !== undefined && azimuth !== undefined) {
          await client.telescopeSlewToAltAzAsync(
            device_number,
            altitude,
            azimuth
          );
          return {
            content: [
              {
                type: "text",
                text: `Slewing telescope to Alt: ${altitude.toFixed(2)}°, Az: ${azimuth.toFixed(2)}°`,
              },
            ],
          };
        } else {
          return {
            content: [
              {
                type: "text",
                text: "Error: Must provide either RA/Dec or Altitude/Azimuth coordinates",
              },
            ],
            isError: true,
          };
        }
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_telescope_park",
    "Park or unpark an ASCOM Alpaca telescope. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      action: z.enum(["park", "unpark"]).describe("Action to perform"),
    },
    async ({ ip, port, device_number, action }) => {
      try {
        const client = new AlpacaClient(ip, port);

        if (action === "park") {
          await client.telescopePark(device_number);
          return {
            content: [{ type: "text", text: "Telescope parking..." }],
          };
        } else {
          await client.telescopeUnpark(device_number);
          return {
            content: [{ type: "text", text: "Telescope unparked." }],
          };
        }
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_telescope_tracking",
    "Enable or disable tracking on an ASCOM Alpaca telescope. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      tracking: z.boolean().describe("Enable (true) or disable (false) tracking"),
    },
    async ({ ip, port, device_number, tracking }) => {
      try {
        const client = new AlpacaClient(ip, port);
        await client.setTelescopeTracking(device_number, tracking);
        return {
          content: [
            {
              type: "text",
              text: `Telescope tracking ${tracking ? "enabled" : "disabled"}.`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_telescope_abort",
    "Abort any slew in progress on an ASCOM Alpaca telescope. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);
        await client.telescopeAbortSlew(device_number);
        return {
          content: [{ type: "text", text: "Telescope slew aborted." }],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ============================================
  // Focuser Tools
  // ============================================

  server.tool(
    "alpaca_focuser_status",
    "Get the status of an ASCOM Alpaca focuser including position, temperature, and movement state. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);

        const [connected, name, position, maxStep, isMoving, temperature, tempComp] =
          await Promise.all([
            client.getConnected("focuser", device_number),
            client.getName("focuser", device_number),
            client.getFocuserPosition(device_number).catch(() => null),
            client.getFocuserMaxStep(device_number).catch(() => null),
            client.getFocuserIsMoving(device_number).catch(() => null),
            client.getFocuserTemperature(device_number).catch(() => null),
            client.getFocuserTempComp(device_number).catch(() => null),
          ]);

        let status = `Focuser: ${name}\n`;
        status += `Connected: ${connected ? "Yes" : "No"}\n`;

        if (connected) {
          if (position !== null) status += `Position: ${position}`;
          if (maxStep !== null) status += ` / ${maxStep}`;
          status += "\n";
          if (isMoving !== null) status += `Moving: ${isMoving ? "Yes" : "No"}\n`;
          if (temperature !== null) status += `Temperature: ${temperature.toFixed(1)}°C\n`;
          if (tempComp !== null) status += `Temp Compensation: ${tempComp ? "On" : "Off"}`;
        }

        return { content: [{ type: "text", text: status }] };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_focuser_move",
    "Move an ASCOM Alpaca focuser to a specific position. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      position: z.number().describe("Target position in steps"),
    },
    async ({ ip, port, device_number, position }) => {
      try {
        const client = new AlpacaClient(ip, port);
        await client.focuserMove(device_number, position);
        return {
          content: [
            { type: "text", text: `Focuser moving to position ${position}.` },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_focuser_halt",
    "Halt an ASCOM Alpaca focuser. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);
        await client.focuserHalt(device_number);
        return {
          content: [{ type: "text", text: "Focuser halted." }],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ============================================
  // Dome Tools
  // ============================================

  server.tool(
    "alpaca_dome_status",
    "Get the status of an ASCOM Alpaca dome including shutter state, position, and slewing status. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);

        const [connected, name, azimuth, altitude, shutterStatus, atHome, atPark, slewing] =
          await Promise.all([
            client.getConnected("dome", device_number),
            client.getName("dome", device_number),
            client.getDomeAzimuth(device_number).catch(() => null),
            client.getDomeAltitude(device_number).catch(() => null),
            client.getDomeShutterStatus(device_number).catch(() => null),
            client.getDomeAtHome(device_number).catch(() => null),
            client.getDomeAtPark(device_number).catch(() => null),
            client.getDomeSlewing(device_number).catch(() => null),
          ]);

        let status = `Dome: ${name}\n`;
        status += `Connected: ${connected ? "Yes" : "No"}\n`;

        if (connected) {
          if (shutterStatus !== null) status += `Shutter: ${formatShutterStatus(shutterStatus)}\n`;
          if (azimuth !== null) status += `Azimuth: ${azimuth.toFixed(1)}°\n`;
          if (altitude !== null) status += `Altitude: ${altitude.toFixed(1)}°\n`;
          if (atHome !== null) status += `At Home: ${atHome ? "Yes" : "No"}\n`;
          if (atPark !== null) status += `At Park: ${atPark ? "Yes" : "No"}\n`;
          if (slewing !== null) status += `Slewing: ${slewing ? "Yes" : "No"}`;
        }

        return { content: [{ type: "text", text: status }] };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_dome_shutter",
    "Open or close an ASCOM Alpaca dome shutter. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      action: z.enum(["open", "close"]).describe("Action to perform"),
    },
    async ({ ip, port, device_number, action }) => {
      try {
        const client = new AlpacaClient(ip, port);

        if (action === "open") {
          await client.domeOpenShutter(device_number);
          return {
            content: [{ type: "text", text: "Dome shutter opening..." }],
          };
        } else {
          await client.domeCloseShutter(device_number);
          return {
            content: [{ type: "text", text: "Dome shutter closing..." }],
          };
        }
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_dome_slew",
    "Slew an ASCOM Alpaca dome to a specific azimuth. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      azimuth: z.number().min(0).max(360).describe("Target azimuth in degrees"),
    },
    async ({ ip, port, device_number, azimuth }) => {
      try {
        const client = new AlpacaClient(ip, port);
        await client.domeSlewToAzimuth(device_number, azimuth);
        return {
          content: [
            { type: "text", text: `Dome slewing to azimuth ${azimuth.toFixed(1)}°.` },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ============================================
  // Filter Wheel Tools
  // ============================================

  server.tool(
    "alpaca_filterwheel_status",
    "Get the status of an ASCOM Alpaca filter wheel including current position and available filters. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);

        const [connected, name, position, names] = await Promise.all([
          client.getConnected("filterwheel", device_number),
          client.getName("filterwheel", device_number),
          client.getFilterWheelPosition(device_number).catch(() => null),
          client.getFilterWheelNames(device_number).catch(() => null),
        ]);

        let status = `Filter Wheel: ${name}\n`;
        status += `Connected: ${connected ? "Yes" : "No"}\n`;

        if (connected && names) {
          const currentFilter = position !== null && position >= 0 ? names[position] : "Moving";
          status += `Current Filter: ${currentFilter} (position ${position})\n`;
          status += `Available Filters:\n`;
          names.forEach((filterName, i) => {
            const marker = i === position ? " ← current" : "";
            status += `  ${i}: ${filterName}${marker}\n`;
          });
        }

        return { content: [{ type: "text", text: status.trim() }] };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_filterwheel_set",
    "Set the position of an ASCOM Alpaca filter wheel. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      position: z.number().min(0).describe("Filter position (0-indexed)"),
    },
    async ({ ip, port, device_number, position }) => {
      try {
        const client = new AlpacaClient(ip, port);
        const names = await client.getFilterWheelNames(device_number);
        await client.setFilterWheelPosition(device_number, position);

        const filterName = names[position] ?? `Position ${position}`;
        return {
          content: [
            { type: "text", text: `Filter wheel moving to ${filterName}.` },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ============================================
  // Rotator Tools
  // ============================================

  server.tool(
    "alpaca_rotator_status",
    "Get the status of an ASCOM Alpaca rotator including position and movement state. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);

        const [connected, name, position, mechanicalPosition, isMoving, targetPosition] =
          await Promise.all([
            client.getConnected("rotator", device_number),
            client.getName("rotator", device_number),
            client.getRotatorPosition(device_number).catch(() => null),
            client.getRotatorMechanicalPosition(device_number).catch(() => null),
            client.getRotatorIsMoving(device_number).catch(() => null),
            client.getRotatorTargetPosition(device_number).catch(() => null),
          ]);

        let status = `Rotator: ${name}\n`;
        status += `Connected: ${connected ? "Yes" : "No"}\n`;

        if (connected) {
          if (position !== null) status += `Position: ${position.toFixed(2)}°\n`;
          if (mechanicalPosition !== null) status += `Mechanical Position: ${mechanicalPosition.toFixed(2)}°\n`;
          if (isMoving !== null) status += `Moving: ${isMoving ? "Yes" : "No"}\n`;
          if (isMoving && targetPosition !== null) status += `Target: ${targetPosition.toFixed(2)}°`;
        }

        return { content: [{ type: "text", text: status.trim() }] };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_rotator_move",
    "Move an ASCOM Alpaca rotator to a specific position. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      position: z.number().describe("Target position in degrees"),
      absolute: z
        .boolean()
        .default(true)
        .describe("Use absolute position (true) or relative move (false)"),
    },
    async ({ ip, port, device_number, position, absolute }) => {
      try {
        const client = new AlpacaClient(ip, port);

        if (absolute) {
          await client.rotatorMoveAbsolute(device_number, position);
          return {
            content: [
              { type: "text", text: `Rotator moving to ${position.toFixed(2)}°.` },
            ],
          };
        } else {
          await client.rotatorMove(device_number, position);
          return {
            content: [
              { type: "text", text: `Rotator moving ${position.toFixed(2)}° relative.` },
            ],
          };
        }
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_rotator_halt",
    "Halt an ASCOM Alpaca rotator. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);
        await client.rotatorHalt(device_number);
        return {
          content: [{ type: "text", text: "Rotator halted." }],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ============================================
  // Switch Tools
  // ============================================

  server.tool(
    "alpaca_switch_status",
    "Get the status of all switches on an ASCOM Alpaca switch device. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);

        const [connected, name, maxSwitch] = await Promise.all([
          client.getConnected("switch", device_number),
          client.getName("switch", device_number),
          client.getSwitchMaxSwitch(device_number),
        ]);

        let status = `Switch Device: ${name}\n`;
        status += `Connected: ${connected ? "Yes" : "No"}\n`;

        if (connected) {
          status += `Switches:\n`;

          for (let i = 0; i < maxSwitch; i++) {
            try {
              const [switchName, switchState, switchValue] = await Promise.all([
                client.getSwitchName(device_number, i),
                client.getSwitch(device_number, i).catch(() => null),
                client.getSwitchValue(device_number, i).catch(() => null),
              ]);

              let switchStatus = `  ${i}: ${switchName}`;
              if (switchState !== null) {
                switchStatus += ` - ${switchState ? "ON" : "OFF"}`;
              }
              if (switchValue !== null && switchValue !== (switchState ? 1 : 0)) {
                switchStatus += ` (${switchValue})`;
              }
              status += switchStatus + "\n";
            } catch {
              // Skip switches that error
            }
          }
        }

        return { content: [{ type: "text", text: status.trim() }] };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_switch_set",
    "Set the state of a switch on an ASCOM Alpaca switch device. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      switch_id: z.number().min(0).describe("Switch ID"),
      state: z.boolean().describe("Switch state (true=ON, false=OFF)"),
    },
    async ({ ip, port, device_number, switch_id, state }) => {
      try {
        const client = new AlpacaClient(ip, port);
        const switchName = await client.getSwitchName(device_number, switch_id);
        await client.setSwitch(device_number, switch_id, state);
        return {
          content: [
            {
              type: "text",
              text: `Switch "${switchName}" set to ${state ? "ON" : "OFF"}.`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_switch_set_value",
    "Set the value of a switch on an ASCOM Alpaca switch device. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      switch_id: z.number().min(0).describe("Switch ID"),
      value: z.number().describe("Switch value"),
    },
    async ({ ip, port, device_number, switch_id, value }) => {
      try {
        const client = new AlpacaClient(ip, port);
        const switchName = await client.getSwitchName(device_number, switch_id);
        await client.setSwitchValue(device_number, switch_id, value);
        return {
          content: [
            {
              type: "text",
              text: `Switch "${switchName}" value set to ${value}.`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ============================================
  // Safety Monitor Tools
  // ============================================

  server.tool(
    "alpaca_safetymonitor_status",
    "Get the status of an ASCOM Alpaca safety monitor. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);

        const [connected, name, isSafe] = await Promise.all([
          client.getConnected("safetymonitor", device_number),
          client.getName("safetymonitor", device_number),
          client.getSafetyMonitorIsSafe(device_number).catch(() => null),
        ]);

        let status = `Safety Monitor: ${name}\n`;
        status += `Connected: ${connected ? "Yes" : "No"}\n`;

        if (connected && isSafe !== null) {
          status += `Status: ${isSafe ? "SAFE" : "UNSAFE"}`;
        }

        return { content: [{ type: "text", text: status }] };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ============================================
  // Cover Calibrator Tools
  // ============================================

  server.tool(
    "alpaca_covercalibrator_status",
    "Get the status of an ASCOM Alpaca cover calibrator including cover and calibrator state. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);

        const [connected, name, coverState, calibratorState, brightness, maxBrightness] =
          await Promise.all([
            client.getConnected("covercalibrator", device_number),
            client.getName("covercalibrator", device_number),
            client.getCoverCalibratorCoverState(device_number).catch(() => null),
            client.getCoverCalibratorCalibratorState(device_number).catch(() => null),
            client.getCoverCalibratorBrightness(device_number).catch(() => null),
            client.getCoverCalibratorMaxBrightness(device_number).catch(() => null),
          ]);

        let status = `Cover Calibrator: ${name}\n`;
        status += `Connected: ${connected ? "Yes" : "No"}\n`;

        if (connected) {
          if (coverState !== null) status += `Cover: ${formatCoverState(coverState)}\n`;
          if (calibratorState !== null) status += `Calibrator: ${formatCalibratorState(calibratorState)}\n`;
          if (brightness !== null && maxBrightness !== null) {
            const pct = Math.round((brightness / maxBrightness) * 100);
            status += `Brightness: ${brightness}/${maxBrightness} (${pct}%)`;
          }
        }

        return { content: [{ type: "text", text: status.trim() }] };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_covercalibrator_cover",
    "Open or close an ASCOM Alpaca cover calibrator cover. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      action: z.enum(["open", "close", "halt"]).describe("Action to perform"),
    },
    async ({ ip, port, device_number, action }) => {
      try {
        const client = new AlpacaClient(ip, port);

        if (action === "open") {
          await client.coverCalibratorOpenCover(device_number);
          return {
            content: [{ type: "text", text: "Cover opening..." }],
          };
        } else if (action === "close") {
          await client.coverCalibratorCloseCover(device_number);
          return {
            content: [{ type: "text", text: "Cover closing..." }],
          };
        } else {
          await client.coverCalibratorHaltCover(device_number);
          return {
            content: [{ type: "text", text: "Cover halted." }],
          };
        }
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_covercalibrator_calibrator",
    "Control an ASCOM Alpaca cover calibrator light. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      action: z.enum(["on", "off"]).describe("Action to perform"),
      brightness: z
        .number()
        .min(0)
        .optional()
        .describe("Brightness level (required when action is 'on')"),
    },
    async ({ ip, port, device_number, action, brightness }) => {
      try {
        const client = new AlpacaClient(ip, port);

        if (action === "on") {
          if (brightness === undefined) {
            return {
              content: [
                { type: "text", text: "Error: brightness is required when turning calibrator on" },
              ],
              isError: true,
            };
          }
          await client.coverCalibratorCalibratorOn(device_number, brightness);
          return {
            content: [
              { type: "text", text: `Calibrator turned on at brightness ${brightness}.` },
            ],
          };
        } else {
          await client.coverCalibratorCalibratorOff(device_number);
          return {
            content: [{ type: "text", text: "Calibrator turned off." }],
          };
        }
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ============================================
  // Camera Tools
  // ============================================

  server.tool(
    "alpaca_camera_status",
    "Get the status of an ASCOM Alpaca camera including temperature, cooler state, and exposure status. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);

        const [
          connected,
          name,
          cameraState,
          ccdTemp,
          setPoint,
          coolerOn,
          coolerPower,
          binX,
          binY,
          gain,
          offset,
          imageReady,
        ] = await Promise.all([
          client.getConnected("camera", device_number),
          client.getName("camera", device_number),
          client.getCameraState(device_number).catch(() => null),
          client.getCameraCCDTemperature(device_number).catch(() => null),
          client.getCameraSetCCDTemperature(device_number).catch(() => null),
          client.getCameraCoolerOn(device_number).catch(() => null),
          client.getCameraCoolerPower(device_number).catch(() => null),
          client.getCameraBinX(device_number).catch(() => null),
          client.getCameraBinY(device_number).catch(() => null),
          client.getCameraGain(device_number).catch(() => null),
          client.getCameraOffset(device_number).catch(() => null),
          client.getCameraImageReady(device_number).catch(() => null),
        ]);

        let status = `Camera: ${name}\n`;
        status += `Connected: ${connected ? "Yes" : "No"}\n`;

        if (connected) {
          if (cameraState !== null) status += `State: ${formatCameraState(cameraState)}\n`;
          if (ccdTemp !== null) {
            status += `CCD Temperature: ${ccdTemp.toFixed(1)}°C`;
            if (setPoint !== null) status += ` (target: ${setPoint.toFixed(1)}°C)`;
            status += "\n";
          }
          if (coolerOn !== null) {
            status += `Cooler: ${coolerOn ? "On" : "Off"}`;
            if (coolerOn && coolerPower !== null) status += ` (${coolerPower.toFixed(0)}% power)`;
            status += "\n";
          }
          if (binX !== null && binY !== null) status += `Binning: ${binX}x${binY}\n`;
          if (gain !== null) status += `Gain: ${gain}\n`;
          if (offset !== null) status += `Offset: ${offset}\n`;
          if (imageReady !== null) status += `Image Ready: ${imageReady ? "Yes" : "No"}`;
        }

        return { content: [{ type: "text", text: status.trim() }] };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_camera_cooler",
    "Control the cooler on an ASCOM Alpaca camera. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      cooler_on: z.boolean().describe("Turn cooler on (true) or off (false)"),
      temperature: z
        .number()
        .optional()
        .describe("Target temperature in Celsius (optional)"),
    },
    async ({ ip, port, device_number, cooler_on, temperature }) => {
      try {
        const client = new AlpacaClient(ip, port);

        if (temperature !== undefined) {
          await client.setCameraSetCCDTemperature(device_number, temperature);
        }
        await client.setCameraCoolerOn(device_number, cooler_on);

        let message = `Camera cooler turned ${cooler_on ? "on" : "off"}`;
        if (cooler_on && temperature !== undefined) {
          message += ` with target temperature ${temperature}°C`;
        }
        message += ".";

        return { content: [{ type: "text", text: message }] };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_camera_expose",
    "Start an exposure on an ASCOM Alpaca camera. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      duration: z.number().min(0).describe("Exposure duration in seconds"),
      light: z
        .boolean()
        .default(true)
        .describe("Light frame (true) or dark frame (false)"),
    },
    async ({ ip, port, device_number, duration, light }) => {
      try {
        const client = new AlpacaClient(ip, port);
        await client.cameraStartExposure(device_number, duration, light);
        return {
          content: [
            {
              type: "text",
              text: `Started ${duration}s ${light ? "light" : "dark"} exposure.`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "alpaca_camera_abort",
    "Abort an exposure on an ASCOM Alpaca camera. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);
        await client.cameraAbortExposure(device_number);
        return {
          content: [{ type: "text", text: "Camera exposure aborted." }],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ============================================
  // Observing Conditions Tools
  // ============================================

  server.tool(
    "alpaca_observingconditions_status",
    "Get the current observing conditions from an ASCOM Alpaca weather station. Note: Device must be connected first using alpaca_device_connect.",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
    },
    async ({ ip, port, device_number }) => {
      try {
        const client = new AlpacaClient(ip, port);

        const [connected, name] = await Promise.all([
          client.getConnected("observingconditions", device_number),
          client.getName("observingconditions", device_number),
        ]);

        let status = `Weather Station: ${name}\n`;
        status += `Connected: ${connected ? "Yes" : "No"}\n`;

        if (connected) {
          // Fetch all weather data in parallel
          const [
            temperature,
            humidity,
            dewPoint,
            pressure,
            windSpeed,
            windDirection,
            windGust,
            cloudCover,
            rainRate,
            skyBrightness,
            skyQuality,
            skyTemperature,
          ] = await Promise.all([
            client.getObservingConditionsTemperature(device_number).catch(() => null),
            client.getObservingConditionsHumidity(device_number).catch(() => null),
            client.getObservingConditionsDewPoint(device_number).catch(() => null),
            client.getObservingConditionsPressure(device_number).catch(() => null),
            client.getObservingConditionsWindSpeed(device_number).catch(() => null),
            client.getObservingConditionsWindDirection(device_number).catch(() => null),
            client.getObservingConditionsWindGust(device_number).catch(() => null),
            client.getObservingConditionsCloudCover(device_number).catch(() => null),
            client.getObservingConditionsRainRate(device_number).catch(() => null),
            client.getObservingConditionsSkyBrightness(device_number).catch(() => null),
            client.getObservingConditionsSkyQuality(device_number).catch(() => null),
            client.getObservingConditionsSkyTemperature(device_number).catch(() => null),
          ]);

          if (temperature !== null) status += `Temperature: ${temperature.toFixed(1)}°C\n`;
          if (humidity !== null) status += `Humidity: ${humidity.toFixed(0)}%\n`;
          if (dewPoint !== null) status += `Dew Point: ${dewPoint.toFixed(1)}°C\n`;
          if (pressure !== null) status += `Pressure: ${pressure.toFixed(1)} hPa\n`;
          if (windSpeed !== null) status += `Wind Speed: ${windSpeed.toFixed(1)} m/s\n`;
          if (windDirection !== null) status += `Wind Direction: ${windDirection.toFixed(0)}°\n`;
          if (windGust !== null) status += `Wind Gust: ${windGust.toFixed(1)} m/s\n`;
          if (cloudCover !== null) status += `Cloud Cover: ${cloudCover.toFixed(0)}%\n`;
          if (rainRate !== null) status += `Rain Rate: ${rainRate.toFixed(1)} mm/hr\n`;
          if (skyBrightness !== null) status += `Sky Brightness: ${skyBrightness.toFixed(1)} lux\n`;
          if (skyQuality !== null) status += `Sky Quality: ${skyQuality.toFixed(2)} mag/arcsec²\n`;
          if (skyTemperature !== null) status += `Sky Temperature: ${skyTemperature.toFixed(1)}°C`;
        }

        return { content: [{ type: "text", text: status.trim() }] };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ============================================
  // Generic Connect/Disconnect Tool
  // ============================================

  server.tool(
    "alpaca_device_connect",
    "Connect or disconnect an ASCOM Alpaca device",
    {
      ip: z.string().describe("IP address of the Alpaca server"),
      port: z.number().describe("Port number of the Alpaca server"),
      device_type: z
        .enum([
          "telescope",
          "camera",
          "dome",
          "focuser",
          "filterwheel",
          "rotator",
          "switch",
          "safetymonitor",
          "covercalibrator",
          "observingconditions",
        ])
        .describe("Type of device"),
      device_number: z
        .number()
        .default(0)
        .describe("Device number (default: 0)"),
      connect: z.boolean().describe("Connect (true) or disconnect (false)"),
    },
    async ({ ip, port, device_type, device_number, connect }) => {
      try {
        const client = new AlpacaClient(ip, port);
        await client.setConnected(device_type, device_number, connect);
        return {
          content: [
            {
              type: "text",
              text: `${device_type} ${connect ? "connected" : "disconnected"}.`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}
