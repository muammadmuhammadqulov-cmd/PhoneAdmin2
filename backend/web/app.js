
async function checkStatus() {
  const status = document.getElementById("status");

  status.textContent = "Tekshirilmoqda...";

  try {
    const response = await fetch("/api/status");
    if (!response.ok) throw new Error("Server javob bermadi");

    const data = await response.json();

    status.textContent =
      data.status === "online" ? "🟢 Server ONLINE" : "🔴 Server OFFLINE";

    document.getElementById("device").textContent =
      data.device === "not_connected" ? "Android ulanmagan" : data.device;

    document.getElementById("battery").textContent = "Android kutilmoqda";
    document.getElementById("storage").textContent = "Android kutilmoqda";
    document.getElementById("network").textContent = "Server ulangan";
  } catch (error) {
    status.textContent = "🔴 Ulanishda xatolik";
    document.getElementById("network").textContent = "Ulanmagan";
  }
}

checkStatus();
