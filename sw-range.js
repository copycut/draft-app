// Builds a 206/416 response from a full cached Response (iOS Safari needs
// Range support to play cached audio). Works in a worker and in Node.
async function rangeResponse(response, rangeHeader) {
  const buf = await response.arrayBuffer();
  const size = buf.byteLength;
  const headers = new Headers(response.headers);
  const m = /^bytes=(\d*)-(\d*)$/.exec((rangeHeader || "").trim());
  let start;
  let end;
  if (m && (m[1] !== "" || m[2] !== "")) {
    if (m[1] === "") {
      // suffix range: last N bytes
      start = Math.max(0, size - Number(m[2]));
      end = size - 1;
    } else {
      start = Number(m[1]);
      end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
    }
  }
  if (start === undefined || start >= size || start > end) {
    headers.set("Content-Range", `bytes */${size}`);
    headers.delete("Content-Length");
    return new Response(null, { status: 416, statusText: "Range Not Satisfiable", headers });
  }
  const chunk = buf.slice(start, end + 1);
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(chunk.byteLength));
  return new Response(chunk, { status: 206, statusText: "Partial Content", headers });
}

globalThis.rangeResponse = rangeResponse;
