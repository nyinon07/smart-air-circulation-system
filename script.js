import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getDatabase, ref, onValue, set } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js";

// 1) Paste your Firebase web app configuration values below.
// Get them from Firebase Console > Project settings > Your apps > Config.
const firebaseConfig = {
  apiKey: "AIzaSyA3_vVKLks2cuhK_4F3F-gA1is4EGZUTbM",
  authDomain: "aeroflow-smart-system.firebaseapp.com",
  databaseURL: "https://aeroflow-smart-system-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "aeroflow-smart-system",
  storageBucket: "aeroflow-smart-system.firebasestorage.app",
  messagingSenderId: "488959251500",
  appId: "1:488959251500:web:de0421c6cde04418282d89"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);

const loginScreen = document.getElementById("login-screen");
const appShell = document.getElementById("app-shell");
const loginForm = document.getElementById("login-form");
const loginMessage = document.getElementById("login-message");

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginMessage.textContent = "Signing in...";
  loginMessage.className = "form-message";
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  try {
    await signInWithEmailAndPassword(auth, email, password);
    loginMessage.textContent = "";
  } catch (error) {
    loginMessage.textContent = friendlyAuthError(error.code);
    loginMessage.className = "form-message error";
  }
});

document.getElementById("logout-button").addEventListener("click", () => signOut(auth));

function friendlyAuthError(code) {
  const messages = {
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/user-not-found": "No account was found for this email.",
    "auth/too-many-requests": "Too many attempts. Please try again later.",
    "auth/invalid-email": "Please enter a valid email address."
  };
  return messages[code] || "Unable to sign in. Check your details and try again.";
}

onAuthStateChanged(auth, (user) => {
  if (user) {
    loginScreen.hidden = true;
    appShell.hidden = false;
    startDatabaseListeners();
  } else {
    appShell.hidden = true;
    loginScreen.hidden = false;
  }
});

let listenersStarted = false;
let temperatureChart;
let monitoringChart;
const historyLabels = [];
const historyValues = [];
const historyTimestamps = [];
let latestMasterHeartbeat = 0;
const DEVICE_OFFLINE_AFTER_MS = 15000;

function updateMasterStatus() {
  const now = Date.now();
  const age = latestMasterHeartbeat ? now - latestMasterHeartbeat : Infinity;
  const online = age >= 0 && age <= DEVICE_OFFLINE_AFTER_MS;
  const status = online ? "ONLINE" : "OFFLINE";
  ["master-status", "master-status-2"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = status;
    el.className = "node-state " + (online ? "node-online" : "node-offline");
  });
  setText(["active-nodes-value"], online ? "1" : "0");
  setText(["active-nodes-value-2"], status);
  const lastSeenText = latestMasterHeartbeat
    ? "Last communication: " + new Date(latestMasterHeartbeat).toLocaleString()
    : "Last communication: no heartbeat received";
  setText(["master-last-seen", "master-last-seen-2"], lastSeenText);
}

function startDatabaseListeners() {
  if (listenersStarted) return;
  listenersStarted = true;

  const connectionRef = ref(database, ".info/connected");
  onValue(connectionRef, (snapshot) => {
    const connected = snapshot.val() === true;
    document.getElementById("connection-label").textContent = connected ? "Database connected" : "Database offline";
    document.getElementById("top-status").textContent = connected ? "DATABASE ONLINE" : "DATABASE OFFLINE";
    document.getElementById("connection-dot").style.background = connected ? "#38c99c" : "#d97777";
  });

  onValue(ref(database, "sensors"), (snapshot) => {
    const sensors = snapshot.val() || {};
    setText(["temperature-value", "temperature-value-2"], formatValue(sensors.temperature));
    setText(["humidity-value", "humidity-value-2"], formatValue(sensors.humidity));
    setText(["air-velocity-value", "air-velocity-value-2"], formatValue(sensors.airVelocity));
    document.getElementById("last-updated").textContent = new Date().toLocaleTimeString([], {hour: "2-digit", minute: "2-digit", second: "2-digit"});
    if (typeof sensors.temperature === "number") addTemperaturePoint(sensors.temperature);
  });

  onValue(ref(database, "ventilation"), (snapshot) => {
    const ventilation = snapshot.val() || {};
    const command = String(ventilation.command || "OFF").toUpperCase();
    const mode = String(ventilation.mode || "MANUAL").toUpperCase();
    const actualState = String(ventilation.actualState || "UNKNOWN").toUpperCase();
    setFanDisplay(actualState);
    setModeDisplay(mode);
    const isManual = mode === "MANUAL";
    ["turn-on", "turn-off", "turn-on-control", "turn-off-control"].forEach(id => {
      document.getElementById(id).disabled = !isManual;
    });
    const note = isManual
      ? `Latest requested command: ${command}. The physical fan status is reported separately.`
      : "Automatic mode is selected. The controller should manage the fan using its programmed thresholds.";
    setText(["control-message", "control-message-2"], note);
  });

  onValue(ref(database, "devices/master"), (snapshot) => {
    const master = snapshot.val() || {};
    // Firmware heartbeat is stored as Unix epoch milliseconds at devices/master/lastSeen.
    latestMasterHeartbeat = Number(master.lastSeen) || 0;
    updateMasterStatus();
  });

  createCharts();
  updateMasterStatus();
  setInterval(updateMasterStatus, 1000);
}

function setText(ids, value) {
  ids.forEach(id => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  });
}
function formatValue(value) {
  return value === undefined || value === null ? "--" : String(value);
}
function setFanDisplay(state) {
  const isOn = state === "ON";
  const known = state === "ON" || state === "OFF";
  ["fan-status", "fan-status-control"].forEach(id => {
    const el = document.getElementById(id);
    el.textContent = known ? (isOn ? "RUNNING" : "STOPPED") : "UNKNOWN";
    el.className = "state-pill " + (isOn ? "on" : "off");
  });
  ["fan-title", "fan-title-control"].forEach(id => {
    document.getElementById(id).textContent = known ? `Fan is ${state}` : "Waiting for hardware status";
  });
  ["fan-symbol", "fan-symbol-control"].forEach(id => {
    document.getElementById(id).classList.toggle("spinning", isOn);
  });
  document.getElementById("fan-description").textContent = known
    ? (isOn ? "The reported fan state is ON." : "The reported fan state is OFF.")
    : "No actual fan state has been reported yet.";
}
function setModeDisplay(mode) {
  const normalized = String(mode).toUpperCase() === "AUTOMATIC" ? "AUTO" : String(mode).toUpperCase();
  document.getElementById("mode-select").value = normalized;
  document.getElementById("mode-select-control").value = normalized;
}

async function sendVentilationCommand(values) {
  const messageIds = ["control-message", "control-message-2"];

  try {
    // Write each permitted child path directly.
    // The Firebase rules grant write access to ventilation/command and
    // ventilation/mode individually, not necessarily to the parent path.
    for (const [key, value] of Object.entries(values)) {
      if (!["command", "mode"].includes(key)) {
        throw new Error(`Unsupported ventilation field: ${key}`);
      }
      await set(ref(database, `ventilation/${key}`), value);
    }

    setText(messageIds, "Command saved to Firebase. Waiting for ESP8266 confirmation...");
  } catch (error) {
    console.error("Firebase ventilation write failed:", error);
    setText(messageIds, `Firebase write failed: ${error.code || error.message}`);
  }
}
document.getElementById("turn-on").addEventListener("click", () => sendVentilationCommand({command: "ON"}));
document.getElementById("turn-off").addEventListener("click", () => sendVentilationCommand({command: "OFF"}));
document.getElementById("turn-on-control").addEventListener("click", () => sendVentilationCommand({command: "ON"}));
document.getElementById("turn-off-control").addEventListener("click", () => sendVentilationCommand({command: "OFF"}));

function handleModeChange(value) {
  const mode = String(value).toUpperCase();
  if (!["AUTO", "MANUAL"].includes(mode)) return;
  setText(["control-message", "control-message-2"], `Saving ${mode} mode to Firebase...`);
  sendVentilationCommand({mode});
}
document.getElementById("mode-select").addEventListener("change", event => {
  document.getElementById("mode-select-control").value = event.target.value;
  handleModeChange(event.target.value);
});
document.getElementById("mode-select-control").addEventListener("change", event => {
  document.getElementById("mode-select").value = event.target.value;
  handleModeChange(event.target.value);
});

function createCharts() {
  if (typeof Chart === "undefined") {
    console.error("Chart.js did not load. Check the Chart.js CDN connection.");
    return;
  }

  const makeConfig = () => ({
    type: "line",
    data: {
      labels: historyLabels,
      datasets: [{
        label: "Temperature (°C)",
        data: historyValues,
        borderColor: "#087da0",
        backgroundColor: "rgba(8, 125, 160, 0.16)",
        fill: true,
        tension: 0.25,
        borderWidth: 3,
        pointRadius: 3,
        pointHoverRadius: 5,
        pointBackgroundColor: "#ffffff",
        pointBorderColor: "#087da0",
        pointBorderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: {intersect: false, mode: "index"},
      plugins: {
        legend: {display: false},
        tooltip: {callbacks: {label: context => ` ${Number(context.parsed.y).toFixed(1)} °C`}}
      },
      scales: {
        y: {
          min: 20,
          max: 30,
          grid: {color: "rgba(45, 112, 135, 0.15)"},
          title: {
            display: true,
            text: "Temperature (°C)",
            color: "#24586a",
            font: {size: 14, weight: "bold"}
          },
          ticks: {
            color: "#24586a",
            font: {size: 13, weight: "bold"},
            stepSize: 2,
            callback: value => Number(value).toFixed(0) + "°"
          }
        },
        x: {
          grid: {display: false},
          ticks: {
            color: "#24586a",
            font: {size: 12, weight: "bold"},
            maxTicksLimit: 6,
            maxRotation: 0,
            autoSkip: true
          }
        }
      }
    }
  });

  const overviewCanvas = document.getElementById("temperatureChart");
  const monitoringCanvas = document.getElementById("monitoringChart");

  if (overviewCanvas) temperatureChart = new Chart(overviewCanvas, makeConfig());
  if (monitoringCanvas) monitoringChart = new Chart(monitoringCanvas, makeConfig());
}
function addTemperaturePoint(value) {
  const now = Date.now();
  const label = new Date(now).toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"});
  historyLabels.push(label);
  historyValues.push(value);
  historyTimestamps.push(now);

  // Keep only the most recent 60 minutes of readings.
  const cutoff = now - 60 * 60 * 1000;
  while (historyTimestamps.length && historyTimestamps[0] < cutoff) {
    historyTimestamps.shift();
    historyLabels.shift();
    historyValues.shift();
  }

  // Use a useful 10°C minimum vertical span, rounded to 2°C intervals.
  if (historyValues.length) {
    const low = Math.min(...historyValues);
    const high = Math.max(...historyValues);
    let axisMin = Math.floor((low - 1) / 2) * 2;
    let axisMax = axisMin + 10;
    if (high + 1 > axisMax) {
      axisMax = Math.ceil((high + 1) / 2) * 2;
      axisMin = axisMax - 10;
    }
    [temperatureChart, monitoringChart].forEach(chart => {
      if (chart) {
        chart.options.scales.y.min = axisMin;
        chart.options.scales.y.max = axisMax;
      }
    });
  }

  [temperatureChart, monitoringChart].forEach(chart => {
    if (chart) chart.update();
  });
}

// Dashboard navigation
const pageDetails = {
  overview: ["Dashboard Overview", "Monitor your indoor environment and ventilation system."],
  monitoring: ["Sensor Monitoring", "View live environmental readings and trends."],
  controls: ["System Controls", "Manage the ventilation unit and operating mode."],
  devices: ["Device Management", "View the ESP8266 master controller."]
};
document.querySelectorAll(".nav-link").forEach(button => {
  button.addEventListener("click", () => {
    const selected = button.dataset.page;
    document.querySelectorAll(".nav-link").forEach(item => item.classList.toggle("active", item === button));
    document.querySelectorAll(".page").forEach(page => page.classList.toggle("active", page.id === `${selected}-page`));
    document.getElementById("page-title").textContent = pageDetails[selected][0];
    document.getElementById("page-subtitle").textContent = pageDetails[selected][1];
  });
});
