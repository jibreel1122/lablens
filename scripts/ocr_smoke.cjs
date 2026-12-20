const path = require("path");
const fs = require("fs");
const { createWorker } = require("tesseract.js");

(async () => {
  const img = path.join(__dirname, "fixtures", "sample-report-en.png");
  const worker = await createWorker("eng", 1);
  const { data } = await worker.recognize(fs.readFileSync(img));
  console.log("CONFIDENCE:", data.confidence);
  console.log(data.text.slice(0, 1800));
  await worker.terminate();
})();
