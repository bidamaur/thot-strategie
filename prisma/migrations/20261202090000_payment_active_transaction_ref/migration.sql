DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Payment"
    WHERE "status" IN ('PENDING', 'VALIDATED')
    GROUP BY "provider", "transactionRef"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot enforce active payment transaction reference uniqueness: resolve existing PENDING/VALIDATED duplicates manually before retrying this migration.';
  END IF;
END $$;

CREATE UNIQUE INDEX "Payment_active_transaction_ref_key"
ON "Payment"("provider", "transactionRef")
WHERE "status" IN ('PENDING', 'VALIDATED');
