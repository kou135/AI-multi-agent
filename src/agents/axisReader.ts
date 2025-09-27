import { defineAgent } from "../framework/mastra-lite.js";
import { Axis } from "../schemas.js";
import { readAxisYaml } from "../tools/readAxisYaml.js";

export interface AxisReaderInput {
  docPath: string;
  companies: string[];
  limit: number;
  recencyDays: number;
}

export interface AxisReadyPayload {
  axis: Axis;
  companies: string[];
  limit: number;
  recencyDays: number;
}

export const axisReaderAgent = defineAgent<AxisReaderInput, AxisReadyPayload>(
  "axis-reader",
  async (input, ctx) => {
    const axis = await readAxisYaml(input.docPath);
    ctx.log("AxisReader", "AXIS情報を読み込みました。", axis);
    return {
      axis,
      companies: input.companies,
      limit: input.limit,
      recencyDays: input.recencyDays
    };
  }
);
