/**
 * Pengendali Tampilan UI Dashboard, Chart.js Telemetri, dan Modal Interaktif
 */
export class DashboardUI {
  constructor({ onDeviceAction, onSaveMqttConfig, onDisconnectMqtt }) {
    this.onDeviceAction = onDeviceAction;
    this.onSaveMqttConfig = onSaveMqttConfig;
    this.onDisconnectMqtt = onDisconnectMqtt;
    this.chart = null;
    this.espOnline = false;
    this.lastEnv = {
      temp: null,
      hum: null,
      rain: null,
      rainAdc: null,
      dhtOk: null,
      fanOnTemp: 38.0,
      fanOffTemp: 35.0,
      tempUpdatedAt: null
    };

    this.devicesGrid = document.getElementById("devices-grid");
    this.initClock();
    this.initChart();
    this.bindModals();
  }

  initClock() {
    const timeEl = document.getElementById("header-time");
    const dateEl = document.getElementById("header-date");

    const tick = () => {
      const now = new Date();
      if (timeEl) {
        timeEl.textContent = now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        });
      }
      if (dateEl) {
        dateEl.textContent = now.toLocaleDateString("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "short",
          year: "numeric"
        });
      }
    };
    tick();
    setInterval(tick, 1000);
  }

  initChart() {
    const canvas = document.getElementById("telemetry-chart");
    if (!canvas || typeof window.Chart === "undefined") return;

    this.chart = new window.Chart(canvas, {
      type: "line",
      data: {
        labels: [],
        datasets: [
          {
            label: "Sinyal Wi-Fi ESP32 (dBm)",
            data: [],
            yAxisID: "y",
            borderColor: "#38bdf8",
            backgroundColor: "rgba(56, 189, 248, 0.14)",
            borderWidth: 2,
            tension: 0.35,
            fill: true,
            spanGaps: true,
            pointRadius: 3
          },
          {
            label: "Suhu Ruangan (°C)",
            data: [],
            yAxisID: "yTemp",
            borderColor: "#fb923c",
            backgroundColor: "rgba(251, 146, 60, 0.12)",
            borderWidth: 2,
            tension: 0.35,
            fill: false,
            spanGaps: true,
            pointRadius: 3
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: "#94a3b8", font: { size: 12 } }
          }
        },
        scales: {
          x: {
            ticks: { color: "#64748b", maxTicksLimit: 8 },
            grid: { color: "rgba(148, 163, 184, 0.08)" }
          },
          y: {
            position: "left",
            suggestedMin: -90,
            suggestedMax: -30,
            ticks: { color: "#38bdf8" },
            grid: { color: "rgba(148, 163, 184, 0.08)" }
          },
          yTemp: {
            position: "right",
            suggestedMin: 20,
            suggestedMax: 42,
            ticks: {
              color: "#fb923c",
              callback: (val) => `${val}°C`
            },
            grid: { drawOnChartArea: false }
          }
        }
      }
    });
  }

  resolvePacketDate(rawTimestamp) {
    if (typeof rawTimestamp === "number" && rawTimestamp > 1700000000) {
      return new Date(rawTimestamp * 1000);
    }
    return new Date();
  }

  pushTelemetryPoint(rssi, temp, rawTimestamp) {
    if (!this.chart) return;
    const labelDate = this.resolvePacketDate(rawTimestamp);
    const label = labelDate.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });

    this.chart.data.labels.push(label);
    this.chart.data.datasets[0].data.push(typeof rssi === "number" ? rssi : null);
    this.chart.data.datasets[1].data.push(typeof temp === "number" ? temp : null);

    if (this.chart.data.labels.length > 20) {
      this.chart.data.labels.shift();
      this.chart.data.datasets[0].data.shift();
      this.chart.data.datasets[1].data.shift();
    }
    this.chart.update("none");
  }

  parseNumericValue(value) {
    if (value === null || value === undefined || value === "" || typeof value === "boolean") {
      return null;
    }
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  formatRainLabel(value) {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value === "boolean") return value ? "Hujan" : "Kering";

    const normalized = String(value).trim().toLowerCase();
    if (["rain", "raining", "hujan", "wet", "basah", "1", "true"].includes(normalized)) {
      return "Hujan";
    }
    if (["dry", "kering", "clear", "cerah", "no_rain", "tidak hujan", "0", "false"].includes(normalized)) {
      return "Kering";
    }
    return String(value).trim();
  }

  updateEnvironmentTelemetry(data, isOnline = this.espOnline) {
    if (typeof isOnline === "boolean") {
      this.espOnline = isOnline;
    }

    const tempEl = document.getElementById("telemetry-temp");
    const humEl = document.getElementById("telemetry-hum");
    const rainEl = document.getElementById("telemetry-rain");
    const badgeEl = document.getElementById("telemetry-temp-badge");
    const hintEl = document.getElementById("telemetry-temp-hint");
    const updatedEl = document.getElementById("telemetry-env-updated");

    if (data && typeof data === "object") {
      const detail = data.detail && typeof data.detail === "object" ? data.detail : {};
      const pktDate = this.resolvePacketDate(data.timestamp);

      const fanOn = this.parseNumericValue(data.fanOnTemp);
      if (fanOn !== null) this.lastEnv.fanOnTemp = fanOn;

      const fanOff = this.parseNumericValue(data.fanOffTemp);
      if (fanOff !== null) this.lastEnv.fanOffTemp = fanOff;

      const rawTemp =
        data.temperature ??
        data.temp ??
        data.suhu ??
        detail.temperature ??
        detail.temp ??
        detail.suhu;
      const parsedTemp = this.parseNumericValue(rawTemp);

      const rawHum =
        data.humidity ??
        data.hum ??
        data.kelembapan ??
        detail.humidity ??
        detail.hum ??
        detail.kelembapan;
      const parsedHum = this.parseNumericValue(rawHum);

      if (parsedTemp !== null) {
        this.lastEnv.temp = parsedTemp;
        this.lastEnv.dhtOk = true;
        this.lastEnv.tempUpdatedAt = pktDate;
      }

      if (parsedHum !== null) {
        this.lastEnv.hum = Math.max(0, Math.min(100, parsedHum));
        if (this.lastEnv.tempUpdatedAt === null) {
          this.lastEnv.tempUpdatedAt = pktDate;
        }
      }

      if (typeof data.dhtOk === "boolean") {
        this.lastEnv.dhtOk = data.dhtOk;
        if (data.dhtOk === false && parsedTemp === null) {
          this.lastEnv.temp = null;
          this.lastEnv.hum = null;
          this.lastEnv.tempUpdatedAt = pktDate;
        }
      }

      const rawRain =
        data.raining ??
        data.rain ??
        data.hujan ??
        data.weather ??
        detail.raining ??
        detail.rain ??
        detail.hujan;
      const parsedRain = this.formatRainLabel(rawRain);
      if (parsedRain !== null) {
        this.lastEnv.rain = parsedRain;
      }

      const rawRainAdc = data.rainAdc ?? detail.rainAdc;
      const parsedRainAdc = this.parseNumericValue(rawRainAdc);
      if (parsedRainAdc !== null) {
        this.lastEnv.rainAdc = Math.round(parsedRainAdc);
      }
    }

    const onT = this.lastEnv.fanOnTemp.toFixed(1);
    const offT = this.lastEnv.fanOffTemp.toFixed(1);

    if (tempEl) {
      tempEl.textContent =
        this.lastEnv.temp !== null ? `${this.lastEnv.temp.toFixed(1)} °C` : "--.- °C";
      if (this.lastEnv.temp === null) {
        tempEl.style.color = "#f8fafc";
      } else if (this.lastEnv.temp >= this.lastEnv.fanOnTemp) {
        tempEl.style.color = "#f87171";
      } else if (this.lastEnv.temp <= this.lastEnv.fanOffTemp) {
        tempEl.style.color = "#34d399";
      } else {
        tempEl.style.color = "#fbbf24";
      }
    }

    if (humEl) {
      humEl.textContent =
        this.lastEnv.hum !== null ? `${Math.round(this.lastEnv.hum)}%` : "--%";
    }

    if (rainEl && this.lastEnv.rain !== null) {
      rainEl.textContent = this.lastEnv.rain;
      rainEl.style.color = this.lastEnv.rain === "Hujan" ? "#38bdf8" : "#34d399";
      if (this.lastEnv.rainAdc !== null) {
        rainEl.title = `Nilai ADC GPIO 34: ${this.lastEnv.rainAdc}`;
      }
    }

    if (updatedEl) {
      updatedEl.textContent = this.lastEnv.tempUpdatedAt
        ? this.lastEnv.tempUpdatedAt.toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
          })
        : "Menunggu suhu...";
    }

    if (badgeEl && hintEl) {
      badgeEl.style.background = "";
      badgeEl.style.color = "";

      if (!this.espOnline && this.lastEnv.temp === null) {
        badgeEl.className = "badge-pill badge-offline";
        badgeEl.textContent = "ESP32 OFFLINE";
        hintEl.textContent = "Menunggu koneksi dan pembacaan sensor suhu dari ESP32...";
      } else if (!this.espOnline && this.lastEnv.temp !== null) {
        badgeEl.className = "badge-pill badge-offline";
        badgeEl.textContent = "DATA TERAKHIR";
        hintEl.textContent = "ESP32 sedang offline • menampilkan pembacaan suhu terakhir";
      } else if (this.lastEnv.dhtOk === false) {
        badgeEl.className = "badge-pill";
        badgeEl.style.background = "rgba(239, 68, 68, 0.2)";
        badgeEl.style.color = "#fca5a5";
        badgeEl.textContent = "DHT22 ERROR";
        hintEl.textContent = "ESP32 online, tetapi sensor DHT22 (GPIO 26) gagal terbaca. Cek kabel VCC/GND/DATA.";
      } else if (this.lastEnv.temp === null) {
        badgeEl.className = "badge-pill";
        badgeEl.textContent = "MENUNGGU DATA";
        hintEl.textContent = "ESP32 online • menunggu pembacaan sensor suhu pertama...";
      } else if (this.lastEnv.temp >= this.lastEnv.fanOnTemp) {
        badgeEl.className = "badge-pill";
        badgeEl.style.background = "rgba(239, 68, 68, 0.2)";
        badgeEl.style.color = "#fca5a5";
        badgeEl.textContent = "LIVE • PANAS";
        hintEl.textContent = `Real-time tiap 3 dtk • Kipas otomatis aktif (≥ ${onT}°C)`;
      } else if (this.lastEnv.temp <= this.lastEnv.fanOffTemp) {
        badgeEl.className = "badge-pill badge-online";
        badgeEl.textContent = "LIVE • NORMAL";
        hintEl.textContent = `Real-time tiap 3 dtk • Kipas otomatis ON ≥ ${onT}°C, OFF ≤ ${offT}°C`;
      } else {
        badgeEl.className = "badge-pill";
        badgeEl.style.background = "rgba(245, 158, 11, 0.2)";
        badgeEl.style.color = "#fcd34d";
        badgeEl.textContent = "LIVE • HANGAT";
        hintEl.textContent = `Real-time tiap 3 dtk • Zona penyangga kipas (${offT}–${onT}°C)`;
      }
    }
  }

  updateMqttStatus(status, brokerHost = "") {
    const pill = document.getElementById("mqtt-status-pill");
    const text = document.getElementById("mqtt-status-text");
    const hostEl = document.getElementById("info-broker-host");

    if (hostEl && brokerHost) hostEl.textContent = brokerHost;
    if (!pill || !text) return;

    pill.classList.remove("status-online", "status-connecting", "status-offline");
    if (status === "CONNECTED") {
      pill.classList.add("status-online");
      text.textContent = "MQTT WSS CONNECTED";
    } else if (status === "CONNECTING") {
      pill.classList.add("status-connecting");
      text.textContent = "CONNECTING WSS...";
    } else {
      pill.classList.add("status-offline");
      text.textContent = "MQTT DISCONNECTED";
    }
  }

  updateEspTelemetry(data, isOnline) {
    const badge = document.getElementById("esp32-lwt-badge");
    if (badge) {
      badge.className = `badge-pill ${isOnline ? "badge-online" : "badge-offline"}`;
      badge.textContent = isOnline ? "ESP32 ONLINE" : "ESP32 OFFLINE";
    }
    this.updateEnvironmentTelemetry(data, isOnline);
    if (!data) return;

    if (data.device) {
      const espIdEl = document.getElementById("info-esp-id");
      if (espIdEl) espIdEl.textContent = data.device;
    }
    if (data.ip) {
      const espIpEl = document.getElementById("info-esp-ip");
      if (espIpEl) espIpEl.textContent = data.ip;
    }

    const rssiVal = typeof data.rssi === "number" ? data.rssi : null;
    const tempVal = this.parseNumericValue(data.temperature ?? data.temp ?? data.suhu);

    if (rssiVal !== null) {
      const espRssiEl = document.getElementById("info-esp-rssi");
      if (espRssiEl) espRssiEl.textContent = `${rssiVal} dBm`;
    }
    if (rssiVal !== null || tempVal !== null) {
      this.pushTelemetryPoint(rssiVal, tempVal, data.timestamp);
    }

    if (typeof data.uptimeSec === "number") {
      const mins = Math.floor(data.uptimeSec / 60);
      const heapKb = data.freeHeap ? `${Math.round(data.freeHeap / 1024)} KB` : "-";
      const espUptimeEl = document.getElementById("info-esp-uptime");
      if (espUptimeEl) espUptimeEl.textContent = `${mins} mnt • Heap ${heapKb}`;
    }
  }

  renderDevices(devices, mqttConnected) {
    if (!this.devicesGrid) return;

    const onlineCount = devices.filter((d) => d.online).length;
    const offlineCount = devices.length - onlineCount;

    document.getElementById("kpi-total").textContent = String(devices.length);
    document.getElementById("kpi-online").textContent = String(onlineCount);
    document.getElementById("kpi-offline").textContent = String(offlineCount);

    const sysStatusEl = document.getElementById("kpi-system-status");
    if (sysStatusEl) {
      sysStatusEl.textContent = !mqttConnected
        ? "DISCONNECTED"
        : onlineCount > 0
        ? "OPERASIONAL"
        : "ESP32 OFFLINE";
    }

    this.devicesGrid.innerHTML = devices
      .map((dev) => {
        const isActiveState = ["ON", "OPEN", "UNLOCKED"].includes(dev.state);
        const stateClass =
          dev.state === "UNKNOWN"
            ? "state-unknown"
            : dev.state === "MOVING"
            ? "state-moving"
            : isActiveState
            ? "state-on"
            : "state-off";

        const isBusy = Boolean(dev.pendingRequestId);
        const lastTime = dev.lastUpdated
          ? dev.lastUpdated.toLocaleTimeString("id-ID")
          : "Belum ada data";

        const subdetail = this.formatDeviceSubdetail(dev);
        const controlsClass =
          dev.controls.length === 3 ? "device-controls three-cols" : "device-controls";

        const buttonsHtml = dev.controls
          .map((ctrl) => {
            const isThisPending = isBusy && dev.pendingAction === ctrl.action;
            const disabledAttr = !mqttConnected || isBusy ? "disabled" : "";
            return `
              <button
                type="button"
                class="btn ${ctrl.style}"
                data-device="${dev.key}"
                data-action="${ctrl.action}"
                ${disabledAttr}
              >
                ${isThisPending ? `<span class="spinner"></span>` : ""}
                <span>${isThisPending ? "Proses..." : ctrl.label}</span>
              </button>
            `;
          })
          .join("");

        const brightnessVal = typeof dev.brightness === "number" ? dev.brightness : 0;
        const dimmerDisabledAttr = !mqttConnected || isBusy ? "disabled" : "";
        const dimmerHtml = dev.hasDimmer
          ? `
            <div class="dimmer-control">
              <div class="dimmer-header">
                <span>Intensitas Cahaya (PWM)</span>
                <span id="dimmer-val-${dev.key}" class="dimmer-value">${brightnessVal}%</span>
              </div>
              <input
                type="range"
                class="dimmer-slider"
                data-dimmer-device="${dev.key}"
                min="0"
                max="100"
                value="${brightnessVal}"
                ${dimmerDisabledAttr}
              />
              <div class="dimmer-presets">
                ${[25, 50, 75, 100]
                  .map(
                    (pct) => `
                  <button
                    type="button"
                    class="dimmer-preset-btn ${brightnessVal === pct && isActiveState ? "is-selected" : ""}"
                    data-dimmer-preset="${dev.key}"
                    data-brightness="${pct}"
                    ${dimmerDisabledAttr}
                  >${pct}%</button>
                `
                  )
                  .join("")}
              </div>
            </div>
          `
          : "";

        return `
          <article class="device-card ${isActiveState && dev.online ? "is-active" : ""}">
            <div class="device-card-top">
              <div class="device-identity">
                <div class="device-icon">${dev.iconSvg}</div>
                <div>
                  <h3 class="device-name">${dev.name}</h3>
                  <span class="device-topic">${dev.topicState}</span>
                </div>
              </div>
              <span class="conn-badge ${dev.online ? "conn-online" : "conn-offline"}">
                ${dev.online ? "ONLINE" : "OFFLINE"}
              </span>
            </div>

            <div class="device-state-box">
              <div class="state-main-row">
                <span class="state-label">Status Aktual</span>
                <span class="state-value ${stateClass}">
                  ${dev.hasDimmer && isActiveState ? `${dev.state} (${brightnessVal}%)` : dev.state}
                </span>
              </div>
              <span class="device-subdetail">${subdetail}</span>
            </div>

            <div class="${controlsClass}">
              ${buttonsHtml}
            </div>

            ${dimmerHtml}

            <div class="device-footer">
              <span>${isBusy ? "Menunggu konfirmasi ESP32..." : "Siap"}</span>
              <span>Update: ${lastTime}</span>
            </div>
          </article>
        `;
      })
      .join("");

    // Bind tombol ON / OFF / OPEN / CLOSE / STOP (langsung eksekusi tanpa modal PIN pintu)
    this.devicesGrid.querySelectorAll("button[data-device]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const device = btn.dataset.device;
        const action = btn.dataset.action;
        this.onDeviceAction?.(device, action);
      });
    });

    // Bind slider kecerahan AC Dimmer (Lampu 1)
    this.devicesGrid.querySelectorAll("input[data-dimmer-device]").forEach((slider) => {
      const device = slider.dataset.dimmerDevice;
      const labelEl = document.getElementById(`dimmer-val-${device}`);

      slider.addEventListener("input", () => {
        if (labelEl) labelEl.textContent = `${slider.value}%`;
      });

      slider.addEventListener("change", () => {
        const brightness = Number(slider.value);
        this.onDeviceAction?.(device, "SET_BRIGHTNESS", { brightness });
      });
    });

    // Bind tombol preset kecerahan (25%, 50%, 75%, 100%)
    this.devicesGrid.querySelectorAll("button[data-dimmer-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const device = btn.dataset.dimmerPreset;
        const brightness = Number(btn.dataset.brightness);
        this.onDeviceAction?.(device, "SET_BRIGHTNESS", { brightness });
      });
    });
  }

  formatDeviceSubdetail(dev) {
    const d = dev.detail || {};
    if (dev.key === "lampu1") {
      const pct = typeof dev.brightness === "number" ? dev.brightness : 0;
      const pwm = typeof d.pwm === "number" ? d.pwm : Math.round((pct / 100) * 255);
      return `AC Light Dimmer • Kecerahan: ${pct}% (PWM ${pwm}/255)`;
    }
    if (dev.key === "lampu2") {
      return `Relay CH2 (4 LED Paralel) • ${dev.online ? "Terhubung (QoS 1)" : "Menunggu ESP32"}`;
    }
    if (dev.key === "jemuran") {
      const motor = d.motor || (dev.state === "MOVING" ? "BERGERAK" : "STANDBY");
      const sensor = d.rain ? `Hujan: ${d.rain}` : "Aktuator Siap";
      return `Motor: ${motor} • ${sensor}`;
    }
    if (dev.key === "pintu" || dev.key === "pintu2") {
      const angleInfo = typeof d.angle === "number" ? ` (${d.angle}°)` : "";
      const posisi =
        dev.state === "OPEN"
          ? `Terbuka${angleInfo}`
          : dev.state === "CLOSED"
          ? `Tertutup${angleInfo}`
          : dev.state;
      return `Aktuator: Motor Servo • Posisi: ${posisi}`;
    }
    return `Relay CH1 • ${dev.online ? "Terhubung (QoS 1)" : "Menunggu ESP32"}`;
  }

  openSettingsModal(savedConfig) {
    if (savedConfig) {
      document.getElementById("cfg-host").value = savedConfig.host || "";
      document.getElementById("cfg-port").value = savedConfig.port || 8084;
      document.getElementById("cfg-path").value = savedConfig.path || "/mqtt";
      document.getElementById("cfg-username").value = savedConfig.username || "web_dashboard";
      document.getElementById("cfg-password").value = savedConfig.password || "";
      const doorPinEl = document.getElementById("cfg-door-pin");
      if (doorPinEl) doorPinEl.value = savedConfig.doorPin || "";
    }
    document.getElementById("mqtt-settings-modal")?.classList.remove("hidden");
  }

  closeModal(modalId) {
    document.getElementById(modalId)?.classList.add("hidden");
  }

  bindModals() {
    document.querySelectorAll("[data-close-modal]").forEach((el) => {
      el.addEventListener("click", () => this.closeModal(el.dataset.closeModal));
    });

    document.getElementById("mqtt-settings-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const config = {
        host: document.getElementById("cfg-host").value.trim(),
        port: Number(document.getElementById("cfg-port").value) || 8084,
        path: document.getElementById("cfg-path").value.trim() || "/mqtt",
        username: document.getElementById("cfg-username").value.trim(),
        password: document.getElementById("cfg-password").value,
        doorPin: document.getElementById("cfg-door-pin")?.value.trim() || ""
      };
      this.closeModal("mqtt-settings-modal");
      this.onSaveMqttConfig?.(config);
    });

    document.getElementById("btn-disconnect-mqtt")?.addEventListener("click", () => {
      this.closeModal("mqtt-settings-modal");
      this.onDisconnectMqtt?.();
    });
  }
}
