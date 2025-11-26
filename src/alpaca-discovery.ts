import dgram from "node:dgram";

const ALPACA_DISCOVERY_PORT = 32227;
const BROADCAST_ADDRESS = "255.255.255.255";
const DISCOVERY_MESSAGE = "alpacadiscovery1";

export interface AlpacaServer {
  ip: string;
  port: number;
  serverName: string;
  manufacturer: string;
  manufacturerVersion: string;
  location: string;
  devices: AlpacaDevice[];
}

export interface AlpacaDevice {
  deviceName: string;
  deviceType: string;
  deviceNumber: number;
  uniqueId: string;
}

interface DiscoveryResponse {
  AlpacaPort: number;
}

interface DescriptionResponse {
  Value: {
    ServerName: string;
    Manufacturer: string;
    ManufacturerVersion: string;
    Location: string;
  };
}

interface ConfiguredDevicesResponse {
  Value: Array<{
    DeviceName: string;
    DeviceType: string;
    DeviceNumber: number;
    UniqueID: string;
  }>;
}

export async function discoverAlpacaDevices(
  timeoutMs: number = 5000
): Promise<AlpacaServer[]> {
  // First, discover all Alpaca servers via UDP broadcast
  const serverEndpoints = await discoverAlpacaServers(timeoutMs);

  // Then fetch details from each server
  const servers: AlpacaServer[] = [];

  for (const endpoint of serverEndpoints) {
    try {
      const server = await getAlpacaServerInfo(endpoint.ip, endpoint.port);
      servers.push(server);
    } catch {
      // Skip servers that don't respond to management API
    }
  }

  return servers;
}

async function discoverAlpacaServers(
  timeoutMs: number
): Promise<Array<{ ip: string; port: number }>> {
  return new Promise((resolve, reject) => {
    const servers: Map<string, { ip: string; port: number }> = new Map();
    const socket = dgram.createSocket({ type: "udp4", reuseAddr: true });

    socket.on("error", (err) => {
      socket.close();
      reject(err);
    });

    socket.on("message", (msg, rinfo) => {
      const ip = rinfo.address;
      const key = `${ip}`;

      if (!servers.has(key)) {
        try {
          const data: DiscoveryResponse = JSON.parse(msg.toString());
          if (data.AlpacaPort) {
            servers.set(key, {
              ip,
              port: data.AlpacaPort,
            });
          }
        } catch {
          // Ignore non-JSON responses
        }
      }
    });

    socket.bind(0, () => {
      socket.setBroadcast(true);

      const message = Buffer.from(DISCOVERY_MESSAGE);

      // Send broadcast messages multiple times for reliability
      let sendCount = 0;
      const sendInterval = setInterval(() => {
        socket.send(message, ALPACA_DISCOVERY_PORT, BROADCAST_ADDRESS);
        sendCount++;
        if (sendCount >= 5) {
          clearInterval(sendInterval);
        }
      }, 500);

      // Wait for responses then return results
      setTimeout(() => {
        clearInterval(sendInterval);
        socket.close();
        resolve(Array.from(servers.values()));
      }, timeoutMs);
    });
  });
}

async function getAlpacaServerInfo(
  ip: string,
  port: number
): Promise<AlpacaServer> {
  const baseUrl = `http://${ip}:${port}`;

  // Get server description
  const descResponse = await fetch(`${baseUrl}/management/v1/description`);
  if (!descResponse.ok) {
    throw new Error(`Failed to get server description: ${descResponse.status}`);
  }
  const description: DescriptionResponse = await descResponse.json();

  // Get configured devices
  const devicesResponse = await fetch(
    `${baseUrl}/management/v1/configureddevices`
  );
  if (!devicesResponse.ok) {
    throw new Error(
      `Failed to get configured devices: ${devicesResponse.status}`
    );
  }
  const devicesData: ConfiguredDevicesResponse = await devicesResponse.json();

  const devices: AlpacaDevice[] = devicesData.Value.map((d) => ({
    deviceName: d.DeviceName,
    deviceType: d.DeviceType,
    deviceNumber: d.DeviceNumber,
    uniqueId: d.UniqueID,
  }));

  return {
    ip,
    port,
    serverName: description.Value.ServerName,
    manufacturer: description.Value.Manufacturer,
    manufacturerVersion: description.Value.ManufacturerVersion,
    location: description.Value.Location,
    devices,
  };
}
