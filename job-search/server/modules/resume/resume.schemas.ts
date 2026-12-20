import { z } from "zod";

export const RESUME_MAX_BYTES = 5 * 1024 * 1024;

// The resume gate reads only PDF and Word files.
const ALLOWED = [".pdf", ".docx"] as const;
export const hasAllowedExtension = (fileName: string) => ALLOWED.some((ext) => fileName.toLowerCase().endsWith(ext));

export const uploadRequestInput = z.object({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine(hasAllowedExtension, "Upload your resume as a PDF or Word (.docx) file."),
  size: z.number().int().positive().max(RESUME_MAX_BYTES, "The file is over 5 MB."),
  mime: z.string().max(120).default(""),
});
export type UploadRequestInput = z.infer<typeof uploadRequestInput>;

export const uploadedInput = z.object({ fileId: z.string().min(1).max(100) });

export const resumeIdParam = z.uuid();
