import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnsureFolioSequences1785000000001
  implements MigrationInterface
{
  name = 'EnsureFolioSequences1785000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE SEQUENCE IF NOT EXISTS public.ventas_folio_seq START 1`,
    );
    await queryRunner.query(
      `CREATE SEQUENCE IF NOT EXISTS public.facturas_folio_seq START 1`,
    );
    await queryRunner.query(
      `SELECT setval(
        'public.ventas_folio_seq',
        COALESCE((SELECT MAX(folio) FROM ventas), 0) + 1,
        false
      )`,
    );
    await queryRunner.query(
      `SELECT setval(
        'public.facturas_folio_seq',
        COALESCE((SELECT MAX(folio) FROM facturas), 0) + 1,
        false
      )`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP SEQUENCE IF EXISTS public.ventas_folio_seq`);
    await queryRunner.query(
      `DROP SEQUENCE IF EXISTS public.facturas_folio_seq`,
    );
  }
}
