import { brotliCompress, constants, gzip } from "node:zlib";
import { promisify } from "node:util";

const brotli = promisify(brotliCompress);
const zip = promisify(gzip);

export const compress = async (request, response, status, headers, body) => {
  const accepted = request.headers["accept-encoding"] ?? "";
  let output = Buffer.from(body);
  const extra = { vary: "Accept-Encoding" };
  if (output.length > 1024) {
    if (/\bbr\b/.test(accepted)) {
      output = await brotli(output, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } });
      extra["content-encoding"] = "br";
    } else if (/\bgzip\b/.test(accepted)) {
      output = await zip(output);
      extra["content-encoding"] = "gzip";
    }
  }
  response.writeHead(status, { ...headers, ...extra, "content-length": output.length });
  response.end(request.method === "HEAD" ? undefined : output);
};
