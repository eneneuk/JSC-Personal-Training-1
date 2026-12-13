import { MealSlotType } from '../types';
import { formatDateDdMmYyyy } from './dateFormat';

export interface ExtractedMealPhotoTimestamp {
  dateIso: string; // YYYY-MM-DD
  timeLabel: string; // HH:MM (24-hour format for <input type="time">)
  assumedMealSlot: MealSlotType;
  source: 'exif' | 'filename' | 'file_timestamp';
  sourceDescription: string;
}

/**
 * Classifies a 24-hour time ("HH:MM") into one of the 5 coaching Meal Slots:
 * - 05:00 – 09:59 -> 'Breakfast'
 * - 10:00 – 11:44 -> 'Mid-Morning Fuel'
 * - 11:45 – 14:29 -> 'Lunch'
 * - 14:30 – 17:29 -> 'Pre/Post-Workout'
 * - 17:30 – 04:59 -> 'Dinner'
 */
export function assumeMealSlotFromTimeLabel(timeLabel: string): MealSlotType {
  const match = /^(\d{1,2}):(\d{2})/.exec(timeLabel.trim());
  if (!match) return 'Lunch';
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 'Lunch';

  const totalMinutes = hours * 60 + minutes;
  if (totalMinutes >= 5 * 60 && totalMinutes < 10 * 60) {
    return 'Breakfast';
  }
  if (totalMinutes >= 10 * 60 && totalMinutes < 11 * 60 + 45) {
    return 'Mid-Morning Fuel';
  }
  if (totalMinutes >= 11 * 60 + 45 && totalMinutes < 14 * 60 + 30) {
    return 'Lunch';
  }
  if (totalMinutes >= 14 * 60 + 30 && totalMinutes < 17 * 60 + 30) {
    return 'Pre/Post-Workout';
  }
  return 'Dinner';
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseExifDateString(raw: string): { dateIso: string; timeLabel: string } | null {
  // Standard EXIF format: "YYYY:MM:DD HH:MM:SS" or ISO-like "YYYY-MM-DD HH:MM:SS"
  const cleaned = raw.replace(/\0/g, '').trim();
  const m =
    /^(20\d{2})[:\-](0[1-9]|1[0-2])[:\-](0[1-9]|[12]\d|3[01])[ T]([01]\d|2[0-3]):([0-5]\d)/.exec(
      cleaned
    );
  if (!m) return null;
  const [, yyyy, mm, dd, hh, min] = m;
  return {
    dateIso: `${yyyy}-${mm}-${dd}`,
    timeLabel: `${hh}:${min}`,
  };
}

function readAsciiString(view: DataView, offset: number, length: number): string {
  let out = '';
  const max = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < max; i++) {
    const code = view.getUint8(i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out;
}

/**
 * Parses binary JPEG EXIF IFD0 and Exif SubIFD for DateTimeOriginal (0x9003),
 * DateTimeDigitized (0x9004), or DateTime (0x0132), and also scans XMP/EXIF ASCII blocks.
 */
function extractExifTimestampFromBuffer(
  buffer: ArrayBuffer
): { dateIso: string; timeLabel: string } | null {
  const view = new DataView(buffer);
  const len = view.byteLength;

  // 1. Check standard JPEG SOI (0xFFD8) and scan markers for APP1 (0xFFE1)
  if (len > 12 && view.getUint16(0, false) === 0xffd8) {
    let offset = 2;
    while (offset + 4 < len) {
      if (view.getUint8(offset) !== 0xff) break;
      const marker = view.getUint8(offset + 1);
      // SOS or EOI
      if (marker === 0xda || marker === 0xd9) break;
      const segmentLength = view.getUint16(offset + 2, false);
      if (segmentLength < 2 || offset + 2 + segmentLength > len) break;

      // APP1 marker (0xFFE1) with "Exif\0\0"
      if (
        marker === 0xe1 &&
        segmentLength >= 14 &&
        readAsciiString(view, offset + 4, 4) === 'Exif'
      ) {
        const tiffStart = offset + 10;
        const byteOrder = view.getUint16(tiffStart, false);
        const littleEndian = byteOrder === 0x4949; // "II"
        if (littleEndian || byteOrder === 0x4d4d) {
          const readU16 = (pos: number) =>
            pos + 2 <= len ? view.getUint16(pos, littleEndian) : 0;
          const readU32 = (pos: number) =>
            pos + 4 <= len ? view.getUint32(pos, littleEndian) : 0;

          const firstIfdOffset = readU32(tiffStart + 4);
          const ifd0Start = tiffStart + firstIfdOffset;

          const parseIfdForDateTags = (ifdPos: number): {
            dateTimeOriginal?: string;
            dateTimeDigitized?: string;
            dateTime?: string;
            exifSubIfdOffset?: number;
          } => {
            const result: {
              dateTimeOriginal?: string;
              dateTimeDigitized?: string;
              dateTime?: string;
              exifSubIfdOffset?: number;
            } = {};
            if (ifdPos + 2 > len) return result;
            const entryCount = readU16(ifdPos);
            for (let i = 0; i < entryCount; i++) {
              const entryOffset = ifdPos + 2 + i * 12;
              if (entryOffset + 12 > len) break;
              const tag = readU16(entryOffset);
              const type = readU16(entryOffset + 2);
              const count = readU32(entryOffset + 4);

              // ExifOffset pointer (0x8769)
              if (tag === 0x8769) {
                result.exifSubIfdOffset = tiffStart + readU32(entryOffset + 8);
              }

              // ASCII string date tags: DateTimeOriginal (0x9003), DateTimeDigitized (0x9004), DateTime (0x0132)
              if ((tag === 0x9003 || tag === 0x9004 || tag === 0x0132) && type === 2 && count >= 19) {
                const valueOffset =
                  count <= 4 ? entryOffset + 8 : tiffStart + readU32(entryOffset + 8);
                if (valueOffset + 19 <= len) {
                  const str = readAsciiString(view, valueOffset, Math.min(count, 32));
                  if (tag === 0x9003) result.dateTimeOriginal = str;
                  else if (tag === 0x9004) result.dateTimeDigitized = str;
                  else if (tag === 0x0132) result.dateTime = str;
                }
              }
            }
            return result;
          };

          const ifd0 = parseIfdForDateTags(ifd0Start);
          let subIfd: ReturnType<typeof parseIfdForDateTags> = {};
          if (ifd0.exifSubIfdOffset && ifd0.exifSubIfdOffset < len) {
            subIfd = parseIfdForDateTags(ifd0.exifSubIfdOffset);
          }

          const bestRaw =
            subIfd.dateTimeOriginal ||
            subIfd.dateTimeDigitized ||
            ifd0.dateTimeOriginal ||
            ifd0.dateTimeDigitized ||
            ifd0.dateTime;

          if (bestRaw) {
            const parsed = parseExifDateString(bestRaw);
            if (parsed) return parsed;
          }
        }
      }

      offset += 2 + segmentLength;
    }
  }

  // 2. Fallback scan for embedded EXIF ASCII ("YYYY:MM:DD HH:MM:SS") or XMP DateTimeOriginal in WebP/HEIC/PNG/JPEG
  try {
    const sliceLen = Math.min(len, 131072);
    const bytes = new Uint8Array(buffer, 0, sliceLen);
    let ascii = '';
    for (let i = 0; i < bytes.length; i++) {
      const c = bytes[i];
      ascii += c >= 32 && c <= 126 ? String.fromCharCode(c) : ' ';
    }

    const exifMatch =
      /\b(20\d{2}):(0[1-9]|1[0-2]):(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):([0-5]\d):([0-5]\d)\b/.exec(
        ascii
      );
    if (exifMatch) {
      const [, yyyy, mm, dd, hh, min] = exifMatch;
      return {
        dateIso: `${yyyy}-${mm}-${dd}`,
        timeLabel: `${hh}:${min}`,
      };
    }

    const xmpMatch =
      /DateTimeOriginal[^0-9]{1,20}(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):([0-5]\d)/.exec(
        ascii
      );
    if (xmpMatch) {
      const [, yyyy, mm, dd, hh, min] = xmpMatch;
      return {
        dateIso: `${yyyy}-${mm}-${dd}`,
        timeLabel: `${hh}:${min}`,
      };
    }
  } catch {
    // ignore scan errors
  }

  return null;
}

/**
 * Checks if the image filename encodes a capture timestamp (e.g. IMG_20261105_083015.jpg or 2026-11-05 13.15.00).
 */
function extractTimestampFromFilename(
  fileName: string
): { dateIso: string; timeLabel: string } | null {
  const m1 =
    /(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[_-]([01]\d|2[0-3])([0-5]\d)([0-5]\d)?/.exec(
      fileName
    );
  if (m1) {
    const [, yyyy, mm, dd, hh, min] = m1;
    return {
      dateIso: `${yyyy}-${mm}-${dd}`,
      timeLabel: `${hh}:${min}`,
    };
  }

  const m2 =
    /(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[_\sT]([01]\d|2[0-3])[.:-]([0-5]\d)/.exec(
      fileName
    );
  if (m2) {
    const [, yyyy, mm, dd, hh, min] = m2;
    return {
      dateIso: `${yyyy}-${mm}-${dd}`,
      timeLabel: `${hh}:${min}`,
    };
  }

  return null;
}

/**
 * Extracts the original photo Date, Time, and assumed Meal Slot from an uploaded image File.
 * Priority:
 * 1. Embedded EXIF DateTimeOriginal / DateTimeDigitized / DateTime
 * 2. Camera timestamp pattern in filename (e.g., IMG_YYYYMMDD_HHMMSS)
 * 3. File's original timestamp (file.lastModified)
 */
export async function extractMealPhotoTimestampAndSlot(
  file: File
): Promise<ExtractedMealPhotoTimestamp> {
  // 1. Try binary EXIF header first
  try {
    const headBlob = file.slice(0, 131072);
    const buffer = await headBlob.arrayBuffer();
    const exif = extractExifTimestampFromBuffer(buffer);
    if (exif) {
      const assumedMealSlot = assumeMealSlotFromTimeLabel(exif.timeLabel);
      return {
        dateIso: exif.dateIso,
        timeLabel: exif.timeLabel,
        assumedMealSlot,
        source: 'exif',
        sourceDescription: `EXIF Original Photo Timestamp (${formatDateDdMmYyyy(exif.dateIso)} at ${exif.timeLabel})`,
      };
    }
  } catch {
    // continue to fallback
  }

  // 2. Try camera filename timestamp pattern
  const fromName = extractTimestampFromFilename(file.name);
  if (fromName) {
    const assumedMealSlot = assumeMealSlotFromTimeLabel(fromName.timeLabel);
    return {
      dateIso: fromName.dateIso,
      timeLabel: fromName.timeLabel,
      assumedMealSlot,
      source: 'filename',
      sourceDescription: `Photo Filename Timestamp (${formatDateDdMmYyyy(fromName.dateIso)} at ${fromName.timeLabel})`,
    };
  }

  // 3. Fallback to file metadata timestamp (file.lastModified)
  const dt = new Date(file.lastModified || Date.now());
  const dateIso = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  const timeLabel = `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
  const assumedMealSlot = assumeMealSlotFromTimeLabel(timeLabel);

  return {
    dateIso,
    timeLabel,
    assumedMealSlot,
    source: 'file_timestamp',
    sourceDescription: `Photo Timestamp (${formatDateDdMmYyyy(dateIso)} at ${timeLabel})`,
  };
}
