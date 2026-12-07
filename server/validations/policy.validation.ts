import { z } from "zod";
import { pageQuery } from "./common.validation";

export const pageQuerySchema = z.object({ ...pageQuery });
