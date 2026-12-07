import {z} from "zod";
export const exportOptionsSchema=z.object({
  pageSize:z.enum(["A4","Letter"]).default("A4"),
  includeSolutions:z.boolean().default(true),
  solutionPlacement:z.enum(["back","after"]).default("back"),
});
export class ExportIntegrityError extends Error {
  constructor(message:string){super(message);this.name="ExportIntegrityError";}
}
