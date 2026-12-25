const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "web")));

app.get("/api/status", (req, res) => {
  res.json({
    status: "online",
    service: "PhoneAdmin",
    time: new Date().toISOString()
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`PhoneAdmin running on port ${PORT}`);
});
