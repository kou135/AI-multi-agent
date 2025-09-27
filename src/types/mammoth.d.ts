declare module "mammoth" {
  interface ConvertResult {
    value: string;
  }

  export function convertToHtml(options: { path?: string; buffer?: ArrayBuffer | Uint8Array }): Promise<ConvertResult>;
  export function extractRawText(options: { path?: string; buffer?: ArrayBuffer | Uint8Array }): Promise<ConvertResult>;
}
