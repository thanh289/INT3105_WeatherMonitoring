const http = require("http");
const zlib = require("zlib");

console.log("\n========================================");
console.log("   COMPRESSION TEST SCRIPT (Node.js)");
console.log("========================================\n");

const endpoints = [
  { path: "/api/weather/Hanoi", name: "Current Weather (small)" },
  { path: "/api/summary/Hanoi", name: "Daily Summary (medium)" },
  { path: "/api/summaries/Hanoi", name: "All Summaries (large)" },
];

// Function to make HTTP request and get raw bytes
function testEndpoint(path, acceptEncoding) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: "localhost",
      port: 5000,
      path: path,
      method: "GET",
      headers: {
        "Accept-Encoding": acceptEncoding,
      },
    };

    const req = http.request(options, (res) => {
      const chunks = [];
      let totalBytes = 0;

      res.on("data", (chunk) => {
        chunks.push(chunk);
        totalBytes += chunk.length;
      });

      res.on("end", () => {
        const buffer = Buffer.concat(chunks);
        const contentEncoding = res.headers["content-encoding"];

        resolve({
          statusCode: res.statusCode,
          contentEncoding: contentEncoding || "none",
          rawSize: totalBytes,
          buffer: buffer,
          headers: res.headers,
        });
      });
    });

    req.on("error", reject);
    req.end();
  });
}

// Function to decompress if needed
function getDecompressedSize(buffer, encoding) {
  return new Promise((resolve, reject) => {
    if (encoding === "gzip") {
      zlib.gunzip(buffer, (err, decompressed) => {
        if (err) reject(err);
        else resolve(decompressed.length);
      });
    } else if (encoding === "deflate") {
      zlib.inflate(buffer, (err, decompressed) => {
        if (err) reject(err);
        else resolve(decompressed.length);
      });
    } else {
      resolve(buffer.length);
    }
  });
}

// Test all endpoints
async function runTests() {
  for (const endpoint of endpoints) {
    console.log(`\x1b[33mTesting: ${endpoint.name}\x1b[0m`);
    console.log(`\x1b[90mEndpoint: ${endpoint.path}\x1b[0m`);
    console.log("-----------------------------------------");

    try {
      // Test WITH compression
      const compressed = await testEndpoint(endpoint.path, "gzip,deflate");

      // Test WITHOUT compression
      const uncompressed = await testEndpoint(endpoint.path, "identity");

      // Get actual uncompressed size for compressed response
      const actualUncompressedSize = await getDecompressedSize(
        compressed.buffer,
        compressed.contentEncoding
      );

      const compressedSize = compressed.rawSize;
      const uncompressedSize = uncompressed.rawSize;
      const savings = ((1 - compressedSize / uncompressedSize) * 100).toFixed(
        2
      );

      console.log(
        `  Uncompressed Size:  \x1b[37m${uncompressedSize} bytes\x1b[0m`
      );
      console.log(
        `  Compressed Size:    \x1b[32m${compressedSize} bytes\x1b[0m`
      );
      console.log(
        `  Content-Encoding:   \x1b[32m${compressed.contentEncoding}\x1b[0m`
      );

      if (compressed.contentEncoding !== "none") {
        console.log(
          `  Decompressed Size:  \x1b[37m${actualUncompressedSize} bytes\x1b[0m`
        );
      }

      const savingsColor =
        savings > 50 ? "\x1b[32m" : savings > 0 ? "\x1b[33m" : "\x1b[31m";
      console.log(`  Bandwidth Savings:  ${savingsColor}${savings}%\x1b[0m`);

      if (savings > 0) {
        console.log(`  \x1b[32m✓ Compression working!\x1b[0m`);
      } else {
        console.log(`  \x1b[33m⚠ Response too small to compress\x1b[0m`);
      }
    } catch (error) {
      console.log(`  \x1b[31mERROR: ${error.message}\x1b[0m`);
    }

    console.log("");
  }

  console.log("========================================");
  console.log("   DETAILED COMPRESSION ANALYSIS");
  console.log("========================================\n");

  // Detailed test for largest endpoint
  const largestEndpoint = endpoints[endpoints.length - 1];
  console.log(`Analyzing: ${largestEndpoint.name}`);
  console.log("-----------------------------------------");

  try {
    const [withGzip, withoutCompression] = await Promise.all([
      testEndpoint(largestEndpoint.path, "gzip"),
      testEndpoint(largestEndpoint.path, "identity"),
    ]);

    console.log("\n\x1b[36mWith Compression:\x1b[0m");
    console.log(`  Transfer Size:      ${withGzip.rawSize} bytes`);
    console.log(`  Content-Encoding:   ${withGzip.contentEncoding}`);
    console.log(`  Content-Type:       ${withGzip.headers["content-type"]}`);

    console.log("\n\x1b[36mWithout Compression:\x1b[0m");
    console.log(`  Transfer Size:      ${withoutCompression.rawSize} bytes`);
    console.log(`  Content-Encoding:   ${withoutCompression.contentEncoding}`);

    const ratio = (
      (1 - withGzip.rawSize / withoutCompression.rawSize) *
      100
    ).toFixed(2);
    const byteSaved = withoutCompression.rawSize - withGzip.rawSize;

    console.log(`\n\x1b[32m✓ Compression Ratio:  ${ratio}%\x1b[0m`);
    console.log(`\x1b[32m✓ Bytes Saved:        ${byteSaved} bytes\x1b[0m`);

    // Calculate bandwidth savings over time
    console.log(
      "\n\x1b[36mProjected Savings (assuming 1000 requests/day):\x1b[0m"
    );
    const dailySavings = ((byteSaved * 1000) / 1024).toFixed(2);
    const monthlySavings = ((dailySavings * 30) / 1024).toFixed(2);
    console.log(`  Daily:    ${dailySavings} KB`);
    console.log(`  Monthly:  ${monthlySavings} MB`);
  } catch (error) {
    console.log(`\x1b[31mERROR: ${error.message}\x1b[0m`);
  }
}

// Run the tests
runTests().catch(console.error);
