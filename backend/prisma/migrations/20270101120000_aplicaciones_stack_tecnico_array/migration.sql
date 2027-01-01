-- AlterTable
-- stackTecnico pasa de texto libre (String?) a lista de texto libre (String[] @default([])).
-- Sin pérdida de datos: un valor existente se conserva como único elemento de la lista nueva;
-- NULL pasa a lista vacía.
ALTER TABLE "aplicaciones" ALTER COLUMN "stackTecnico" DROP DEFAULT;
ALTER TABLE "aplicaciones" ALTER COLUMN "stackTecnico" TYPE TEXT[] USING (
  CASE WHEN "stackTecnico" IS NULL THEN ARRAY[]::TEXT[] ELSE ARRAY["stackTecnico"] END
);
ALTER TABLE "aplicaciones" ALTER COLUMN "stackTecnico" SET NOT NULL;
ALTER TABLE "aplicaciones" ALTER COLUMN "stackTecnico" SET DEFAULT ARRAY[]::TEXT[];
