import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export interface ProbeResult {
  supported: boolean;
  durationMs: number;
  reason?: string;
}

interface FfprobeStream {
  codec_type?: string;
  codec_name?: string;
}

interface FfprobeOutput {
  format?: {
    duration?: string;
  };
  streams?: FfprobeStream[];
}

export async function probeMp4File(filePath: string): Promise<ProbeResult> {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        "-protocol_whitelist",
        "file",
        filePath,
      ],
      { timeout: 10000, maxBuffer: 1024 * 1024 }
    );

    const data = JSON.parse(stdout) as FfprobeOutput;
    const durationSec = Number(data.format?.duration ?? 0);
    if (!Number.isFinite(durationSec) || durationSec <= 0) {
      return { supported: false, durationMs: 0, reason: "Unreadable or zero duration" };
    }

    const streams = data.streams ?? [];
    const videoStream = streams.find((s) => s.codec_type === "video");
    if (!videoStream || !["h264", "hevc"].includes(videoStream.codec_name ?? "")) {
      return {
        supported: false,
        durationMs: Math.round(durationSec * 1000),
        reason: `Unsupported video codec: ${videoStream?.codec_name ?? "none"} (expected h264 or hevc)`,
      };
    }

    const audioStreams = streams.filter((s) => s.codec_type === "audio");
    for (const audio of audioStreams) {
      if (audio.codec_name !== "aac") {
        return {
          supported: false,
          durationMs: Math.round(durationSec * 1000),
          reason: `Unsupported audio codec: ${audio.codec_name ?? "unknown"} (expected aac or no audio)`,
        };
      }
    }

    return {
      supported: true,
      durationMs: Math.round(durationSec * 1000),
    };
  } catch (err) {
    return {
      supported: false,
      durationMs: 0,
      reason: err instanceof Error ? err.message : "ffprobe failed",
    };
  }
}
