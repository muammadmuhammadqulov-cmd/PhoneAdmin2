async function checkStatus() {
  const status = document.getElementById("status");

  status.textContent = "Tekshirilmoqda...";

  try {
    const response = await fetch("/api/status");
    const data = await response.json();

    status.textContent = data.status === "online"
      ? "Server ishlayapti"
      : "Server ishlamayapti";
  } catch (error) {
    status.textContent = "Server bilan aloqa yo‘q";
  }
}

checkStatus();
