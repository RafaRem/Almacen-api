CREATE SEQUENCE IF NOT EXISTS public.ventas_folio_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.facturas_folio_seq START 1;

SELECT setval(
  'public.ventas_folio_seq',
  COALESCE((SELECT MAX(folio) FROM ventas), 0) + 1,
  false
);

SELECT setval(
  'public.facturas_folio_seq',
  COALESCE((SELECT MAX(folio) FROM facturas), 0) + 1,
  false
);
