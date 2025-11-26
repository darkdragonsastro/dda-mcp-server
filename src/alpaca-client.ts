/**
 * ASCOM Alpaca Client
 *
 * A client for interacting with ASCOM Alpaca devices.
 * Implements the Alpaca Device API v1 specification.
 */

export class NotConnectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotConnectedError";
  }
}

export type AlpacaDeviceType =
  | "telescope"
  | "camera"
  | "dome"
  | "focuser"
  | "filterwheel"
  | "rotator"
  | "switch"
  | "safetymonitor"
  | "covercalibrator"
  | "observingconditions";

export interface AlpacaResponse<T = unknown> {
  Value: T;
  ClientTransactionID: number;
  ServerTransactionID: number;
  ErrorNumber: number;
  ErrorMessage: string;
}

let clientTransactionId = 1;

function getNextTransactionId(): number {
  return clientTransactionId++;
}

export class AlpacaClient {
  private baseUrl: string;
  private clientId: number;

  constructor(ip: string, port: number, clientId: number = 1) {
    this.baseUrl = `http://${ip}:${port}/api/v1`;
    this.clientId = clientId;
  }

  private async get<T>(
    deviceType: AlpacaDeviceType,
    deviceNumber: number,
    endpoint: string
  ): Promise<T> {
    const transactionId = getNextTransactionId();
    const url = `${this.baseUrl}/${deviceType}/${deviceNumber}/${endpoint}?ClientID=${this.clientId}&ClientTransactionID=${transactionId}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data: AlpacaResponse<T> = await response.json();
    if (data.ErrorNumber && data.ErrorNumber !== 0) {
      // Check for "not connected" errors (error 1031 or message contains "not connected")
      const isNotConnected =
        data.ErrorNumber === 1031 ||
        (data.ErrorMessage &&
          data.ErrorMessage.toLowerCase().includes("not connected"));

      if (isNotConnected) {
        throw new NotConnectedError(
          `Device is not connected. Use alpaca_device_connect to connect first.`
        );
      }
      throw new Error(`Alpaca error ${data.ErrorNumber}: ${data.ErrorMessage}`);
    }

    return data.Value;
  }

  private async put<T = void>(
    deviceType: AlpacaDeviceType,
    deviceNumber: number,
    endpoint: string,
    params: Record<string, string | number | boolean> = {}
  ): Promise<T> {
    const transactionId = getNextTransactionId();
    const url = `${this.baseUrl}/${deviceType}/${deviceNumber}/${endpoint}`;

    const body = new URLSearchParams();
    body.append("ClientID", this.clientId.toString());
    body.append("ClientTransactionID", transactionId.toString());

    for (const [key, value] of Object.entries(params)) {
      body.append(key, value.toString());
    }

    const response = await fetch(url, {
      method: "PUT",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data: AlpacaResponse<T> = await response.json();
    if (data.ErrorNumber && data.ErrorNumber !== 0) {
      // Check for "not connected" errors (error 1031 or message contains "not connected")
      const isNotConnected =
        data.ErrorNumber === 1031 ||
        (data.ErrorMessage &&
          data.ErrorMessage.toLowerCase().includes("not connected"));

      if (isNotConnected) {
        throw new NotConnectedError(
          `Device is not connected. Use alpaca_device_connect to connect first.`
        );
      }
      throw new Error(`Alpaca error ${data.ErrorNumber}: ${data.ErrorMessage}`);
    }

    return data.Value;
  }

  // ============================================
  // Common methods (all device types)
  // ============================================

  async getConnected(
    deviceType: AlpacaDeviceType,
    deviceNumber: number
  ): Promise<boolean> {
    return this.get<boolean>(deviceType, deviceNumber, "connected");
  }

  async setConnected(
    deviceType: AlpacaDeviceType,
    deviceNumber: number,
    connected: boolean
  ): Promise<void> {
    await this.put(deviceType, deviceNumber, "connected", {
      Connected: connected,
    });
  }

  async getName(
    deviceType: AlpacaDeviceType,
    deviceNumber: number
  ): Promise<string> {
    return this.get<string>(deviceType, deviceNumber, "name");
  }

  async getDescription(
    deviceType: AlpacaDeviceType,
    deviceNumber: number
  ): Promise<string> {
    return this.get<string>(deviceType, deviceNumber, "description");
  }

  async getDriverInfo(
    deviceType: AlpacaDeviceType,
    deviceNumber: number
  ): Promise<string> {
    return this.get<string>(deviceType, deviceNumber, "driverinfo");
  }

  async getDriverVersion(
    deviceType: AlpacaDeviceType,
    deviceNumber: number
  ): Promise<string> {
    return this.get<string>(deviceType, deviceNumber, "driverversion");
  }

  // ============================================
  // Telescope methods
  // ============================================

  async getTelescopeRightAscension(deviceNumber: number): Promise<number> {
    return this.get<number>("telescope", deviceNumber, "rightascension");
  }

  async getTelescopeDeclination(deviceNumber: number): Promise<number> {
    return this.get<number>("telescope", deviceNumber, "declination");
  }

  async getTelescopeAltitude(deviceNumber: number): Promise<number> {
    return this.get<number>("telescope", deviceNumber, "altitude");
  }

  async getTelescopeAzimuth(deviceNumber: number): Promise<number> {
    return this.get<number>("telescope", deviceNumber, "azimuth");
  }

  async getTelescopeTracking(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("telescope", deviceNumber, "tracking");
  }

  async setTelescopeTracking(
    deviceNumber: number,
    tracking: boolean
  ): Promise<void> {
    await this.put("telescope", deviceNumber, "tracking", {
      Tracking: tracking,
    });
  }

  async getTelescopeAtHome(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("telescope", deviceNumber, "athome");
  }

  async getTelescopeAtPark(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("telescope", deviceNumber, "atpark");
  }

  async getTelescopeSlewing(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("telescope", deviceNumber, "slewing");
  }

  async telescopeSlewToCoordinatesAsync(
    deviceNumber: number,
    ra: number,
    dec: number
  ): Promise<void> {
    await this.put("telescope", deviceNumber, "slewtocoordinatesasync", {
      RightAscension: ra,
      Declination: dec,
    });
  }

  async telescopeSlewToAltAzAsync(
    deviceNumber: number,
    altitude: number,
    azimuth: number
  ): Promise<void> {
    await this.put("telescope", deviceNumber, "slewtoaltazasync", {
      Altitude: altitude,
      Azimuth: azimuth,
    });
  }

  async telescopeAbortSlew(deviceNumber: number): Promise<void> {
    await this.put("telescope", deviceNumber, "abortslew");
  }

  async telescopePark(deviceNumber: number): Promise<void> {
    await this.put("telescope", deviceNumber, "park");
  }

  async telescopeUnpark(deviceNumber: number): Promise<void> {
    await this.put("telescope", deviceNumber, "unpark");
  }

  async telescopeFindHome(deviceNumber: number): Promise<void> {
    await this.put("telescope", deviceNumber, "findhome");
  }

  // ============================================
  // Focuser methods
  // ============================================

  async getFocuserPosition(deviceNumber: number): Promise<number> {
    return this.get<number>("focuser", deviceNumber, "position");
  }

  async getFocuserIsMoving(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("focuser", deviceNumber, "ismoving");
  }

  async getFocuserMaxStep(deviceNumber: number): Promise<number> {
    return this.get<number>("focuser", deviceNumber, "maxstep");
  }

  async getFocuserTemperature(deviceNumber: number): Promise<number> {
    return this.get<number>("focuser", deviceNumber, "temperature");
  }

  async getFocuserTempComp(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("focuser", deviceNumber, "tempcomp");
  }

  async setFocuserTempComp(
    deviceNumber: number,
    tempComp: boolean
  ): Promise<void> {
    await this.put("focuser", deviceNumber, "tempcomp", { TempComp: tempComp });
  }

  async focuserMove(deviceNumber: number, position: number): Promise<void> {
    await this.put("focuser", deviceNumber, "move", { Position: position });
  }

  async focuserHalt(deviceNumber: number): Promise<void> {
    await this.put("focuser", deviceNumber, "halt");
  }

  // ============================================
  // Dome methods
  // ============================================

  async getDomeAltitude(deviceNumber: number): Promise<number> {
    return this.get<number>("dome", deviceNumber, "altitude");
  }

  async getDomeAzimuth(deviceNumber: number): Promise<number> {
    return this.get<number>("dome", deviceNumber, "azimuth");
  }

  async getDomeAtHome(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("dome", deviceNumber, "athome");
  }

  async getDomeAtPark(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("dome", deviceNumber, "atpark");
  }

  async getDomeSlewing(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("dome", deviceNumber, "slewing");
  }

  async getDomeShutterStatus(deviceNumber: number): Promise<number> {
    // 0=Open, 1=Closed, 2=Opening, 3=Closing, 4=Error
    return this.get<number>("dome", deviceNumber, "shutterstatus");
  }

  async domeOpenShutter(deviceNumber: number): Promise<void> {
    await this.put("dome", deviceNumber, "openshutter");
  }

  async domeCloseShutter(deviceNumber: number): Promise<void> {
    await this.put("dome", deviceNumber, "closeshutter");
  }

  async domeSlewToAzimuth(
    deviceNumber: number,
    azimuth: number
  ): Promise<void> {
    await this.put("dome", deviceNumber, "slewtoazimuth", { Azimuth: azimuth });
  }

  async domeAbortSlew(deviceNumber: number): Promise<void> {
    await this.put("dome", deviceNumber, "abortslew");
  }

  async domePark(deviceNumber: number): Promise<void> {
    await this.put("dome", deviceNumber, "park");
  }

  async domeFindHome(deviceNumber: number): Promise<void> {
    await this.put("dome", deviceNumber, "findhome");
  }

  // ============================================
  // Filter Wheel methods
  // ============================================

  async getFilterWheelPosition(deviceNumber: number): Promise<number> {
    return this.get<number>("filterwheel", deviceNumber, "position");
  }

  async setFilterWheelPosition(
    deviceNumber: number,
    position: number
  ): Promise<void> {
    await this.put("filterwheel", deviceNumber, "position", {
      Position: position,
    });
  }

  async getFilterWheelNames(deviceNumber: number): Promise<string[]> {
    return this.get<string[]>("filterwheel", deviceNumber, "names");
  }

  async getFilterWheelFocusOffsets(deviceNumber: number): Promise<number[]> {
    return this.get<number[]>("filterwheel", deviceNumber, "focusoffsets");
  }

  // ============================================
  // Rotator methods
  // ============================================

  async getRotatorPosition(deviceNumber: number): Promise<number> {
    return this.get<number>("rotator", deviceNumber, "position");
  }

  async getRotatorMechanicalPosition(deviceNumber: number): Promise<number> {
    return this.get<number>("rotator", deviceNumber, "mechanicalposition");
  }

  async getRotatorIsMoving(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("rotator", deviceNumber, "ismoving");
  }

  async getRotatorTargetPosition(deviceNumber: number): Promise<number> {
    return this.get<number>("rotator", deviceNumber, "targetposition");
  }

  async rotatorMove(deviceNumber: number, position: number): Promise<void> {
    await this.put("rotator", deviceNumber, "move", { Position: position });
  }

  async rotatorMoveAbsolute(
    deviceNumber: number,
    position: number
  ): Promise<void> {
    await this.put("rotator", deviceNumber, "moveabsolute", {
      Position: position,
    });
  }

  async rotatorHalt(deviceNumber: number): Promise<void> {
    await this.put("rotator", deviceNumber, "halt");
  }

  // ============================================
  // Switch methods
  // ============================================

  async getSwitchMaxSwitch(deviceNumber: number): Promise<number> {
    return this.get<number>("switch", deviceNumber, "maxswitch");
  }

  async getSwitchName(
    deviceNumber: number,
    switchId: number
  ): Promise<string> {
    return this.get<string>(
      "switch",
      deviceNumber,
      `getswitchname?Id=${switchId}`
    );
  }

  async getSwitchDescription(
    deviceNumber: number,
    switchId: number
  ): Promise<string> {
    return this.get<string>(
      "switch",
      deviceNumber,
      `getswitchdescription?Id=${switchId}`
    );
  }

  async getSwitch(deviceNumber: number, switchId: number): Promise<boolean> {
    return this.get<boolean>("switch", deviceNumber, `getswitch?Id=${switchId}`);
  }

  async getSwitchValue(
    deviceNumber: number,
    switchId: number
  ): Promise<number> {
    return this.get<number>(
      "switch",
      deviceNumber,
      `getswitchvalue?Id=${switchId}`
    );
  }

  async setSwitch(
    deviceNumber: number,
    switchId: number,
    state: boolean
  ): Promise<void> {
    await this.put("switch", deviceNumber, "setswitch", {
      Id: switchId,
      State: state,
    });
  }

  async setSwitchValue(
    deviceNumber: number,
    switchId: number,
    value: number
  ): Promise<void> {
    await this.put("switch", deviceNumber, "setswitchvalue", {
      Id: switchId,
      Value: value,
    });
  }

  // ============================================
  // Safety Monitor methods
  // ============================================

  async getSafetyMonitorIsSafe(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("safetymonitor", deviceNumber, "issafe");
  }

  // ============================================
  // Cover Calibrator methods
  // ============================================

  async getCoverCalibratorCoverState(deviceNumber: number): Promise<number> {
    // 0=NotPresent, 1=Closed, 2=Moving, 3=Open, 4=Unknown, 5=Error
    return this.get<number>("covercalibrator", deviceNumber, "coverstate");
  }

  async getCoverCalibratorCalibratorState(
    deviceNumber: number
  ): Promise<number> {
    // 0=NotPresent, 1=Off, 2=NotReady, 3=Ready, 4=Unknown, 5=Error
    return this.get<number>("covercalibrator", deviceNumber, "calibratorstate");
  }

  async getCoverCalibratorBrightness(deviceNumber: number): Promise<number> {
    return this.get<number>("covercalibrator", deviceNumber, "brightness");
  }

  async getCoverCalibratorMaxBrightness(deviceNumber: number): Promise<number> {
    return this.get<number>("covercalibrator", deviceNumber, "maxbrightness");
  }

  async coverCalibratorOpenCover(deviceNumber: number): Promise<void> {
    await this.put("covercalibrator", deviceNumber, "opencover");
  }

  async coverCalibratorCloseCover(deviceNumber: number): Promise<void> {
    await this.put("covercalibrator", deviceNumber, "closecover");
  }

  async coverCalibratorHaltCover(deviceNumber: number): Promise<void> {
    await this.put("covercalibrator", deviceNumber, "haltcover");
  }

  async coverCalibratorCalibratorOn(
    deviceNumber: number,
    brightness: number
  ): Promise<void> {
    await this.put("covercalibrator", deviceNumber, "calibratoron", {
      Brightness: brightness,
    });
  }

  async coverCalibratorCalibratorOff(deviceNumber: number): Promise<void> {
    await this.put("covercalibrator", deviceNumber, "calibratoroff");
  }

  // ============================================
  // Camera methods
  // ============================================

  async getCameraState(deviceNumber: number): Promise<number> {
    // 0=Idle, 1=Waiting, 2=Exposing, 3=Reading, 4=Download, 5=Error
    return this.get<number>("camera", deviceNumber, "camerastate");
  }

  async getCameraCCDTemperature(deviceNumber: number): Promise<number> {
    return this.get<number>("camera", deviceNumber, "ccdtemperature");
  }

  async getCameraSetCCDTemperature(deviceNumber: number): Promise<number> {
    return this.get<number>("camera", deviceNumber, "setccdtemperature");
  }

  async setCameraSetCCDTemperature(
    deviceNumber: number,
    temperature: number
  ): Promise<void> {
    await this.put("camera", deviceNumber, "setccdtemperature", {
      SetCCDTemperature: temperature,
    });
  }

  async getCameraCoolerOn(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("camera", deviceNumber, "cooleron");
  }

  async setCameraCoolerOn(
    deviceNumber: number,
    coolerOn: boolean
  ): Promise<void> {
    await this.put("camera", deviceNumber, "cooleron", { CoolerOn: coolerOn });
  }

  async getCameraCoolerPower(deviceNumber: number): Promise<number> {
    return this.get<number>("camera", deviceNumber, "coolerpower");
  }

  async getCameraImageReady(deviceNumber: number): Promise<boolean> {
    return this.get<boolean>("camera", deviceNumber, "imageready");
  }

  async getCameraPercentCompleted(deviceNumber: number): Promise<number> {
    return this.get<number>("camera", deviceNumber, "percentcompleted");
  }

  async getCameraBinX(deviceNumber: number): Promise<number> {
    return this.get<number>("camera", deviceNumber, "binx");
  }

  async setCameraBinX(deviceNumber: number, binX: number): Promise<void> {
    await this.put("camera", deviceNumber, "binx", { BinX: binX });
  }

  async getCameraBinY(deviceNumber: number): Promise<number> {
    return this.get<number>("camera", deviceNumber, "biny");
  }

  async setCameraBinY(deviceNumber: number, binY: number): Promise<void> {
    await this.put("camera", deviceNumber, "biny", { BinY: binY });
  }

  async getCameraGain(deviceNumber: number): Promise<number> {
    return this.get<number>("camera", deviceNumber, "gain");
  }

  async setCameraGain(deviceNumber: number, gain: number): Promise<void> {
    await this.put("camera", deviceNumber, "gain", { Gain: gain });
  }

  async getCameraOffset(deviceNumber: number): Promise<number> {
    return this.get<number>("camera", deviceNumber, "offset");
  }

  async setCameraOffset(deviceNumber: number, offset: number): Promise<void> {
    await this.put("camera", deviceNumber, "offset", { Offset: offset });
  }

  async cameraStartExposure(
    deviceNumber: number,
    duration: number,
    light: boolean
  ): Promise<void> {
    await this.put("camera", deviceNumber, "startexposure", {
      Duration: duration,
      Light: light,
    });
  }

  async cameraStopExposure(deviceNumber: number): Promise<void> {
    await this.put("camera", deviceNumber, "stopexposure");
  }

  async cameraAbortExposure(deviceNumber: number): Promise<void> {
    await this.put("camera", deviceNumber, "abortexposure");
  }

  // ============================================
  // Observing Conditions methods
  // ============================================

  async getObservingConditionsTemperature(
    deviceNumber: number
  ): Promise<number> {
    return this.get<number>("observingconditions", deviceNumber, "temperature");
  }

  async getObservingConditionsHumidity(deviceNumber: number): Promise<number> {
    return this.get<number>("observingconditions", deviceNumber, "humidity");
  }

  async getObservingConditionsPressure(deviceNumber: number): Promise<number> {
    return this.get<number>("observingconditions", deviceNumber, "pressure");
  }

  async getObservingConditionsWindSpeed(deviceNumber: number): Promise<number> {
    return this.get<number>("observingconditions", deviceNumber, "windspeed");
  }

  async getObservingConditionsWindDirection(
    deviceNumber: number
  ): Promise<number> {
    return this.get<number>(
      "observingconditions",
      deviceNumber,
      "winddirection"
    );
  }

  async getObservingConditionsWindGust(deviceNumber: number): Promise<number> {
    return this.get<number>("observingconditions", deviceNumber, "windgust");
  }

  async getObservingConditionsCloudCover(
    deviceNumber: number
  ): Promise<number> {
    return this.get<number>("observingconditions", deviceNumber, "cloudcover");
  }

  async getObservingConditionsDewPoint(deviceNumber: number): Promise<number> {
    return this.get<number>("observingconditions", deviceNumber, "dewpoint");
  }

  async getObservingConditionsRainRate(deviceNumber: number): Promise<number> {
    return this.get<number>("observingconditions", deviceNumber, "rainrate");
  }

  async getObservingConditionsSkyBrightness(
    deviceNumber: number
  ): Promise<number> {
    return this.get<number>(
      "observingconditions",
      deviceNumber,
      "skybrightness"
    );
  }

  async getObservingConditionsSkyQuality(
    deviceNumber: number
  ): Promise<number> {
    return this.get<number>("observingconditions", deviceNumber, "skyquality");
  }

  async getObservingConditionsSkyTemperature(
    deviceNumber: number
  ): Promise<number> {
    return this.get<number>(
      "observingconditions",
      deviceNumber,
      "skytemperature"
    );
  }

  async observingConditionsRefresh(deviceNumber: number): Promise<void> {
    await this.put("observingconditions", deviceNumber, "refresh");
  }
}
