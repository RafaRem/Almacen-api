import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnsureFolioSequences1785000000001 implements MigrationInterface {
  name = 'EnsureFolioSequences1785000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE SEQUENCE IF NOT EXISTS public.ventas_folio_seq START 1`,
    );
    await queryRunner.query(
      `CREATE SEQUENCE IF NOT EXISTS public.facturas_folio_seq START 1`,
    );
    await queryRunner.query(`
      DO $$
      DECLARE
        max_folio bigint;
        seq_last bigint;
        seq_called boolean;
        next_value bigint;
      BEGIN
        SELECT COALESCE(MAX(folio), 0) INTO max_folio FROM public.ventas;

        SELECT last_value, is_called
          INTO seq_last, seq_called
          FROM public.ventas_folio_seq;

        next_value := CASE
          WHEN seq_called THEN seq_last + 1
          ELSE seq_last
        END;

        IF next_value <= max_folio THEN
          PERFORM setval(
            'public.ventas_folio_seq',
            max_folio + 1,
            false
          );
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$
      DECLARE
        max_folio bigint;
        seq_last bigint;
        seq_called boolean;
        next_value bigint;
      BEGIN
        SELECT COALESCE(MAX(folio), 0) INTO max_folio FROM public.facturas;

        SELECT last_value, is_called
          INTO seq_last, seq_called
          FROM public.facturas_folio_seq;

        next_value := CASE
          WHEN seq_called THEN seq_last + 1
          ELSE seq_last
        END;

        IF next_value <= max_folio THEN
          PERFORM setval(
            'public.facturas_folio_seq',
            max_folio + 1,
            false
          );
        END IF;
      END $$;
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Las secuencias son aditivas y seguras de conservar.
  }
}
