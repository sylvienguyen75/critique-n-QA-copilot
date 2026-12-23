import { connection } from "next/server";
import { hasLiveModel } from "@/lib/analyze";

export async function GET() {
  await connection();
  return Response.json({
    liveAnalysis: hasLiveModel(),
    figmaImport: Boolean(process.env.FIGMA_ACCESS_TOKEN),
  });
}
