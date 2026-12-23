// The plain square code any phone camera can read.
import qrcode from 'qrcode-generator';

/** How many squares it has each way, and which of them are dark. */
export function codeOf(link: string) {
  const code = qrcode(0, 'M');
  code.addData(link);
  code.make();
  const size = code.getModuleCount();
  const isDark = (row: number, col: number) =>
    row >= 0 && col >= 0 && row < size && col < size && code.isDark(row, col);
  return { size, isDark };
}
