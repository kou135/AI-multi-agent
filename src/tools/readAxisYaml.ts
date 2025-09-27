import { promises as fs } from "fs";
import { load as loadYaml } from "js-yaml";
import { convertToHtml } from "mammoth";
import { load as loadHtml } from "cheerio";
import { Axis, AxisSchema } from "../schemas.js";

const AXIS_START = "AXIS-START";
const AXIS_END = "AXIS-END";

async function ensureFileReadable(path: string) {
  await fs.access(path);
}

export async function readAxisYaml(docPath: string): Promise<Axis> {
  await ensureFileReadable(docPath);
  const { value: html } = await convertToHtml({ path: docPath });
  const match = html.match(new RegExp(`<!--\\s*${AXIS_START}\\s*-->[\\s\\S]*?<!--\\s*${AXIS_END}\\s*-->`, "i"));

  if (!match) {
    throw new Error("AXISセクションが見つかりませんでした。");
  }

  const fragmentHtml = match[0]
    .replace(new RegExp(`<!--\\s*${AXIS_START}\\s*-->`, "i"), "")
    .replace(new RegExp(`<!--\\s*${AXIS_END}\\s*-->`, "i"), "");

  const $ = loadHtml(`<div>${fragmentHtml}</div>`);
  const textContent = $("div").text();

  const parsed = loadYaml(textContent);
  const axis = AxisSchema.parse(parsed);
  return axis;
}
