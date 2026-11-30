import { ToolDetail } from "./tool-detail";

export default async function ToolPage({ params }: PageProps<"/tools/[toolId]">) {
  const { toolId } = await params;
  return <ToolDetail toolId={toolId} />;
}
