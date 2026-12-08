-- AlterTable
ALTER TABLE "VehiculeSuivi" ADD COLUMN "fichierUrl" TEXT NOT NULL DEFAULT '';
ALTER TABLE "VehiculeSuivi" ADD COLUMN "fichierNom" TEXT NOT NULL DEFAULT '';
ALTER TABLE "VehiculeSuivi" ADD COLUMN "fichierMime" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "VehiculeObservation" ADD COLUMN "fichierUrl" TEXT NOT NULL DEFAULT '';
ALTER TABLE "VehiculeObservation" ADD COLUMN "fichierNom" TEXT NOT NULL DEFAULT '';
ALTER TABLE "VehiculeObservation" ADD COLUMN "fichierMime" TEXT NOT NULL DEFAULT '';
