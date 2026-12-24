import { strFromU8, unzipSync } from "fflate";

export const MAX_MATERIAL_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_MATERIAL_CHARS_PER_FILE = 50_000;
export const MAX_MATERIAL_CHARS_TOTAL = 150_000;

export const ACCEPTED_MATERIAL_FILES =
  ".txt,.md,.markdown,.csv,.tsv,.json,.yaml,.yml,.xml,.html,.htm,.tex,.log,.pdf,.docx,text/*";

export type ChatMaterial = {
  id: string;
  name: string;
  size: number;
  content: string;
  truncated: boolean;
};

export type ExtractedMaterial = {
  content: string;
  truncated: boolean;
};

const TEXT_EXTENSIONS = new Set([
  "txt",
  "md",
  "markdown",
  "csv",
  "tsv",
  "json",
  "yaml",
  "yml",
  "xml",
  "tex",
  "log",
]);

const HTML_EXTENSIONS = new Set(["html", "htm"]);

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function truncateToLimit(text: string, limit: number): ExtractedMaterial {
  if (text.length <= limit) {
    return { content: text, truncated: false };
  }

  const marker = `\n\n[Truncated after ${limit.toLocaleString()} characters.]`;
  if (limit <= marker.length) {
    return { content: text.slice(0, limit), truncated: true };
  }

  return {
    content: `${text.slice(0, limit - marker.length)}${marker}`,
    truncated: true,
  };
}

export async function extractMaterialContent(
  file: File,
  limit = MAX_MATERIAL_CHARS_PER_FILE,
): Promise<ExtractedMaterial> {
  if (file.size > MAX_MATERIAL_FILE_BYTES) {
    throw new Error(
      `${file.name} is larger than ${Math.round(MAX_MATERIAL_FILE_BYTES / 1024 / 1024)} MB.`,
    );
  }

  const extension = file.name.includes(".")
    ? file.name.slice(file.name.lastIndexOf(".") + 1).toLowerCase()
    : "";

  let text: string;
  if (extension === "pdf" || file.type === "application/pdf") {
    text = await extractPdfText(file);
  } else if (extension === "docx" || file.type === DOCX_MIME) {
    text = await extractDocxText(file);
  } else if (HTML_EXTENSIONS.has(extension) || file.type === "text/html") {
    text = extractHtmlText(await file.text());
  } else if (
    TEXT_EXTENSIONS.has(extension) ||
    file.type.startsWith("text/") ||
    file.type === "application/json" ||
    file.type === "application/xml"
  ) {
    text = await file.text();
  } else {
    throw new Error(
      `Unsupported file type for ${file.name}. Upload text, Markdown, HTML, PDF, or DOCX files.`,
    );
  }

  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    throw new Error(`No readable text found in ${file.name}.`);
  }

  return truncateToLimit(normalized, limit);
}

function extractHtmlText(html: string): string {
  const document = new DOMParser().parseFromString(html, "text/html");
  document.querySelectorAll("script, style, noscript").forEach((element) => {
    element.remove();
  });
  return document.body.textContent ?? "";
}

async function extractDocxText(file: File): Promise<string> {
  const archive = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const xml = archive["word/document.xml"];
  if (!xml) {
    throw new Error(`Could not read the document body in ${file.name}.`);
  }

  const document = new DOMParser().parseFromString(
    strFromU8(xml),
    "application/xml",
  );
  if (document.querySelector("parsererror")) {
    throw new Error(`Could not read ${file.name}.`);
  }

  return Array.from(document.getElementsByTagName("w:p"), (paragraph) =>
    Array.from(
      paragraph.getElementsByTagName("w:t"),
      (node) => node.textContent ?? "",
    ).join(""),
  ).join("\n");
}

async function extractPdfText(file: File): Promise<string> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
  });
  const pdf = await loadingTask.promise;

  try {
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) =>
          "str" in item ? `${item.str}${item.hasEOL ? "\n" : " "}` : "",
        )
        .join("");
      pages.push(pageText.trim());
    }
    return pages.join("\n\n");
  } finally {
    await loadingTask.destroy();
  }
}
