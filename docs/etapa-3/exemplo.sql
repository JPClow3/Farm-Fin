-- Dados fictícios para um banco de demonstração com as migrações do Farm-Fin.
-- A transação exige uma organização de demonstração ainda não cadastrada.
BEGIN;
INSERT INTO organizations (id,name) VALUES ('a0000000-0000-4000-8000-000000000001','Fazenda Santa Fé — demonstração');
DO $$
DECLARE
  org uuid := 'a0000000-0000-4000-8000-000000000001';
  fornecedor int; cliente int; item int; classe int; nota int;
BEGIN
  INSERT INTO pessoas (organization_id,tipo,razao_social) VALUES (org,'FORNECEDOR','Posto Horizonte Rural') RETURNING id INTO fornecedor;
  INSERT INTO produtos (organization_id,descricao) VALUES (org,'Óleo diesel S10 a granel') RETURNING id INTO item;
  INSERT INTO classificacao (organization_id,tipo,descricao) VALUES (org,'DESPESA','Abastecimento de máquinas agrícolas') RETURNING id INTO classe;
  INSERT INTO movimento_contas (organization_id,tipo,numero_nota_fiscal,data_emissao,descricao,valor_total,pessoa_id)
    VALUES (org,'APAGAR','45892','2026-11-12','Entrega de 500 litros de óleo diesel S10',3250.00,fornecedor) RETURNING id INTO nota;
  INSERT INTO movimento_produto VALUES (nota,item);
  INSERT INTO movimento_classificacao VALUES (nota,classe);
  INSERT INTO parcela_contas (movimento_id,identificacao,numero_parcela,data_vencimento,valor_parcela)
    VALUES (nota,'1/2',1,'2026-12-12',1625.00),(nota,'2/2',2,'2027-01-12',1625.00);
  INSERT INTO pessoas (organization_id,tipo,razao_social) VALUES (org,'FORNECEDOR','Oficina Boa Safra') RETURNING id INTO fornecedor;
  INSERT INTO movimento_contas (organization_id,tipo,numero_nota_fiscal,data_emissao,descricao,valor_total,pessoa_id)
    VALUES (org,'APAGAR','7301','2026-11-20','Revisão do sistema hidráulico da colheitadeira',980,fornecedor) RETURNING id INTO nota;
  INSERT INTO parcela_contas (movimento_id,identificacao,data_vencimento,valor_parcela) VALUES (nota,'ÚNICA','2026-12-20',980);
  INSERT INTO pessoas (organization_id,tipo,razao_social) VALUES (org,'CLIENTE','Cooperativa Vale do Cerrado') RETURNING id INTO cliente;
  INSERT INTO movimento_contas (organization_id,tipo,numero_nota_fiscal,data_emissao,descricao,valor_total,pessoa_id)
    VALUES (org,'ARECEBER','2140','2026-11-18','Venda de 100 sacas de milho',6600,cliente) RETURNING id INTO nota;
  INSERT INTO parcela_contas (movimento_id,identificacao,data_vencimento,valor_parcela) VALUES (nota,'ÚNICA','2026-12-18',6600);
END $$;
COMMIT;
