-- Carga fictícia de 2024 a 2026 para o Grupo Agropecuário Santa Fé.
-- Um único comando atômico. A repetição ignora as NFs de demonstração já lançadas.
DO $$
DECLARE
  org constant uuid := 'a0000000-0000-4000-8000-000000000001';
  fazenda constant uuid := md5('farm-fin-demo:santa-fe:fazenda')::uuid;
  banco constant uuid := md5('farm-fin-demo:santa-fe:banco')::uuid;
  cliente constant uuid := md5('farm-fin-demo:santa-fe:cliente')::uuid;
  dados record;
  ano integer;
  safra uuid;
  parceiro uuid;
  financeiro uuid;
  parcela_financeira uuid;
  pessoa integer;
  faturado_demo integer;
  faturado_beltrano integer;
  movimento integer;
  classe integer;
  produto integer;
  tipo_pessoa text;
  tipo_classe text;
  parcela integer;
  quantidade_parcelas integer;
  vencimento date;
  baixa date;
  valor_parcela numeric(14, 2);
  situacao text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.organizations
    WHERE id = org AND name = 'Grupo Agropecuário Santa Fé' AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Organização Santa Fé não encontrada.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('farm-fin-demo:santa-fe:2024-2026'));

  INSERT INTO public.farms (id, organization_id, name, location, total_area)
  VALUES (fazenda, org, 'Fazenda Santa Fé — Demonstração', 'Mato Grosso - MT', 720)
  ON CONFLICT (id) DO NOTHING;

  FOR ano IN 2024..2026 LOOP
    safra := md5('farm-fin-demo:santa-fe:safra:' || ano)::uuid;
    INSERT INTO public.crop_seasons (id, organization_id, name, start_date, end_date, is_current)
    VALUES (safra, org, 'Safra ' || ano || ' — Demonstração',
      make_date(ano, 1, 1), make_date(ano, 12, 31), ano = 2026)
    ON CONFLICT (id) DO NOTHING;
  END LOOP;

  INSERT INTO public.bank_accounts (id, organization_id, bank_name, balance)
  VALUES (banco, org, 'Conta de demonstração — Santa Fé', 250000)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.customers (id, organization_id, name)
  VALUES (cliente, org, 'Cooperativa Grão Exemplo — Demonstração')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.pessoas (organization_id, tipo, razao_social, documento)
  VALUES (org, 'FATURADO', 'BELTRANO DE SOUZA', '11111111111')
  ON CONFLICT (organization_id, tipo, documento) WHERE documento IS NOT NULL DO NOTHING;
  SELECT p.id INTO STRICT faturado_beltrano FROM public.pessoas p
  WHERE p.organization_id = org AND p.tipo = 'FATURADO' AND p.documento = '11111111111'
    AND upper(btrim(p.razao_social)) = 'BELTRANO DE SOUZA';

  SELECT p.id INTO faturado_demo FROM public.pessoas p
  WHERE p.organization_id = org AND p.tipo = 'FATURADO' AND p.razao_social = 'Santa Fé — Demonstração'
  ORDER BY p.id LIMIT 1;
  IF faturado_demo IS NULL THEN
    INSERT INTO public.pessoas (organization_id, tipo, razao_social)
    VALUES (org, 'FATURADO', 'Santa Fé — Demonstração') RETURNING id INTO faturado_demo;
  END IF;

  FOR dados IN
    WITH itens (ordem, tipo, nome, categoria, item) AS (
      VALUES
        (0, 'APAGAR', 'Agrodefesa Exemplo — Demonstração', 'INSUMOS AGRÍCOLAS',
         'Inseticida demonstrativo — controle de lagartas'),
        (1, 'APAGAR', 'Solos Exemplo — Demonstração', 'MANUTENÇÃO E OPERAÇÃO',
         'Calcário dolomítico demonstrativo — corretivo de acidez do solo'),
        (2, 'APAGAR', 'Nutrição Vegetal Exemplo — Demonstração', 'INSUMOS AGRÍCOLAS',
         'Adubo NPK demonstrativo — nutrição vegetal'),
        (3, 'ARECEBER', 'Cooperativa Grão Exemplo — Demonstração', 'VENDA DE GRÃOS',
         'Soja em grão — demonstração'),
        (4, 'APAGAR', 'Agrodefesa Exemplo — Demonstração', 'INSUMOS AGRÍCOLAS',
         'Fungicida demonstrativo — controle de oídio'),
        (5, 'APAGAR', 'Mecânica Rural Exemplo — Demonstração', 'MANUTENÇÃO E OPERAÇÃO',
         'Filtro hidráulico demonstrativo para colheitadeira')
    ), meses AS (
      SELECT data::date AS emissao, row_number() OVER (ORDER BY data)::int AS ordem
      FROM generate_series(date '2024-01-01', date '2026-12-01', interval '1 month') AS data
    )
    SELECT '990' || to_char(m.emissao, 'YYMM') AS nf, m.emissao, i.tipo, i.nome, i.categoria, i.item,
      (2500 + 430 * m.ordem)::numeric AS valor, m.ordem % 3 <> 0 AS quitada,
      false AS beltrano, false AS duas_parcelas
    FROM meses m JOIN itens i ON i.ordem = m.ordem % 6
    WHERE m.emissao <> date '2025-09-01'
    UNION ALL
    SELECT * FROM (VALUES
      ('9909251', date '2025-09-03', 'APAGAR', 'Agrodefesa Exemplo — Demonstração', 'INSUMOS AGRÍCOLAS',
       'Inseticida demonstrativo — controle de percevejos', 48500, true, false, false),
      ('9909252', date '2025-09-14', 'APAGAR', 'Solos Exemplo — Demonstração', 'MANUTENÇÃO E OPERAÇÃO',
       'Calcário dolomítico demonstrativo — corretivo de acidez do solo', 22000, true, true, false),
      ('9909253', date '2025-09-25', 'APAGAR', 'Agrodefesa Exemplo — Demonstração', 'INSUMOS AGRÍCOLAS',
       'Fungicida demonstrativo — controle de ferrugem-asiática', 73000, true, false, false),
      ('9910251', date '2025-10-08', 'APAGAR', 'Solos Exemplo — Demonstração', 'MANUTENÇÃO E OPERAÇÃO',
       'Gesso agrícola demonstrativo — condicionador de solo', 12500, false, true, true),
      ('9901261', date '2026-01-12', 'APAGAR', 'Nutrição Vegetal Exemplo — Demonstração', 'INSUMOS AGRÍCOLAS',
       'Adubo foliar demonstrativo — nutrição vegetal', 8450, false, true, true),
      ('9903261', date '2026-03-12', 'APAGAR', 'Agrodefesa Exemplo — Demonstração', 'INSUMOS AGRÍCOLAS',
       'Inseticida e fungicida demonstrativo — controle de lagartas e ferrugem-asiática', 184500, true, false, false)
    ) AS exemplos(nf, emissao, tipo, nome, categoria, item, valor, quitada, beltrano, duas_parcelas)
    ORDER BY emissao, nf
  LOOP
    IF EXISTS (
      SELECT 1 FROM public.movimento_contas m
      WHERE m.organization_id = org AND m.numero_nota_fiscal = dados.nf
        AND m.descricao LIKE '[DEMONSTRAÇÃO] %'
    ) THEN CONTINUE;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.movimento_contas m
      WHERE m.organization_id = org AND m.numero_nota_fiscal = dados.nf
    ) THEN
      RAISE EXCEPTION 'Número reservado para demonstração em uso: %', dados.nf;
    END IF;

    safra := md5('farm-fin-demo:santa-fe:safra:' || extract(year FROM dados.emissao)::int)::uuid;
    tipo_pessoa := CASE dados.tipo WHEN 'APAGAR' THEN 'FORNECEDOR' ELSE 'CLIENTE' END;
    tipo_classe := CASE dados.tipo WHEN 'APAGAR' THEN 'DESPESA' ELSE 'RECEITA' END;
    parceiro := md5('farm-fin-demo:santa-fe:parceiro:' || dados.nome)::uuid;

    SELECT p.id INTO pessoa FROM public.pessoas p
    WHERE p.organization_id = org AND p.tipo = tipo_pessoa AND p.razao_social = dados.nome
    ORDER BY p.id LIMIT 1;
    IF pessoa IS NULL THEN
      INSERT INTO public.pessoas (organization_id, tipo, razao_social) VALUES (org, tipo_pessoa, dados.nome)
      RETURNING id INTO pessoa;
    END IF;

    INSERT INTO public.classificacao (organization_id, tipo, descricao)
    VALUES (org, tipo_classe, dados.categoria) ON CONFLICT DO NOTHING;
    SELECT c.id INTO STRICT classe FROM public.classificacao c
    WHERE c.organization_id = org AND c.tipo = tipo_classe AND c.descricao = dados.categoria;

    INSERT INTO public.produtos (organization_id, descricao)
    VALUES (org, dados.item) ON CONFLICT DO NOTHING;
    SELECT p.id INTO STRICT produto FROM public.produtos p
    WHERE p.organization_id = org AND p.descricao = dados.item;

    INSERT INTO public.movimento_contas
      (organization_id, tipo, numero_nota_fiscal, data_emissao, descricao, valor_total, pessoa_id, faturado_id)
    VALUES (org, dados.tipo, dados.nf, dados.emissao, '[DEMONSTRAÇÃO] ' || dados.item, dados.valor,
      pessoa, CASE WHEN dados.beltrano THEN faturado_beltrano ELSE faturado_demo END)
    RETURNING id INTO movimento;

    INSERT INTO public.movimento_classificacao VALUES (movimento, classe);
    INSERT INTO public.movimento_produto VALUES (movimento, produto);
    IF dados.tipo = 'APAGAR' THEN
      INSERT INTO public.suppliers (id, organization_id, name)
      VALUES (parceiro, org, dados.nome) ON CONFLICT (id) DO NOTHING;
    END IF;

    quantidade_parcelas := CASE WHEN dados.duas_parcelas THEN 2 ELSE 1 END;
    FOR parcela IN 1..quantidade_parcelas LOOP
      vencimento := (dados.emissao + make_interval(months => parcela))::date;
      baixa := CASE WHEN dados.quitada AND vencimento - 10 <= current_date THEN vencimento - 10 END;
      situacao := CASE WHEN baixa IS NOT NULL THEN 'pago' WHEN vencimento < current_date THEN 'vencido' ELSE 'pendente' END;
      valor_parcela := CASE parcela
        WHEN 1 THEN round(dados.valor / quantidade_parcelas, 2)
        ELSE dados.valor - round(dados.valor / quantidade_parcelas, 2)
      END;
      financeiro := md5('farm-fin-demo:santa-fe:nf:' || dados.nf || ':' || parcela)::uuid;
      parcela_financeira := md5('farm-fin-demo:santa-fe:parcela:' || dados.nf || ':' || parcela)::uuid;

      INSERT INTO public.parcela_contas (movimento_id, identificacao, numero_parcela, data_vencimento, valor_parcela)
      VALUES (movimento, parcela || '/' || quantidade_parcelas, parcela, vencimento, valor_parcela);

      IF dados.tipo = 'APAGAR' THEN
        INSERT INTO public.payables
          (id, organization_id, farm_id, crop_season_id, supplier_id, description, category_name,
           supplier_name, amount, due_date, status, installments, payment_date, paid_amount,
           bank_account_id, document_type, document_number, include_in_lcdpr)
        VALUES (financeiro, org, fazenda, safra, parceiro, '[DEMONSTRAÇÃO] ' || dados.item, dados.categoria,
          dados.nome, valor_parcela, vencimento, situacao, parcela || '/' || quantidade_parcelas,
          baixa, CASE WHEN baixa IS NOT NULL THEN valor_parcela END,
          CASE WHEN baixa IS NOT NULL THEN banco END, 'Nota Fiscal', dados.nf, false);

        INSERT INTO public.payable_installments
          (id, payable_id, amount, due_date, status, installment_number, total_installments)
        VALUES (parcela_financeira, financeiro, valor_parcela, vencimento, situacao, parcela, quantidade_parcelas);

        IF baixa IS NOT NULL THEN
          INSERT INTO public.payable_payments
            (payable_id, payable_installment_id, bank_account_id, amount_paid, payment_date, notes)
          VALUES (financeiro, parcela_financeira, banco, valor_parcela, baixa, 'Pagamento de demonstração');
        END IF;
      ELSE
        INSERT INTO public.receivables
          (id, organization_id, farm_id, crop_season_id, customer_id, customer_name, crop, description,
           quantity, bags_quantity, unit_price, total_amount, due_date, status, received_date,
           bank_account_id, document_type, document_number, include_in_lcdpr)
        VALUES (financeiro, org, fazenda, safra, cliente, dados.nome, 'Soja', '[DEMONSTRAÇÃO] ' || dados.item,
          100, 100, valor_parcela / 100, valor_parcela, vencimento, situacao, baixa,
          CASE WHEN baixa IS NOT NULL THEN banco END, 'Nota Fiscal', dados.nf, false);

        INSERT INTO public.receivable_installments
          (id, receivable_id, amount, due_date, status, installment_number, total_installments)
        VALUES (parcela_financeira, financeiro, valor_parcela, vencimento, situacao, parcela, quantidade_parcelas);

        IF baixa IS NOT NULL THEN
          INSERT INTO public.receivable_payments
            (receivable_id, receivable_installment_id, bank_account_id, amount_paid, payment_date, notes)
          VALUES (financeiro, parcela_financeira, banco, valor_parcela, baixa, 'Recebimento de demonstração');
        END IF;
      END IF;
    END LOOP;
  END LOOP;
END
$$;
