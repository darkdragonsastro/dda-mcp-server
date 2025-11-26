import dgram from "node:dgram";

export interface Device {
  deviceType: string;
  deviceName: string;
  serialNumber: string;
  ip: string;
}

const DISCOVERY_PORT = 3546;
const BROADCAST_ADDRESS = "255.255.255.255";
const DISCOVERY_MESSAGE = "darkdragons";

export async function discoverDevices(
  timeoutMs: number = 5000
): Promise<Device[]> {
  return new Promise((resolve, reject) => {
    const devices: Map<string, Device> = new Map();
    const socket = dgram.createSocket({ type: "udp4", reuseAddr: true });

    socket.on("error", (err) => {
      socket.close();
      reject(err);
    });

    socket.on("message", (msg, rinfo) => {
      const ip = rinfo.address;

      if (!devices.has(ip)) {
        try {
          const data = JSON.parse(msg.toString());
          devices.set(ip, {
            deviceType: data.deviceType,
            deviceName: data.deviceName,
            serialNumber: data.serialNumber,
            ip,
          });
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
        socket.send(message, DISCOVERY_PORT, BROADCAST_ADDRESS);
        sendCount++;
        if (sendCount >= 5) {
          clearInterval(sendInterval);
        }
      }, 500);

      // Wait for responses then return results
      setTimeout(() => {
        clearInterval(sendInterval);
        socket.close();
        resolve(Array.from(devices.values()));
      }, timeoutMs);
    });
  });
}
