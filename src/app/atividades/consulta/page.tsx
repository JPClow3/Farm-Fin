'use client';

import { useState, type FormEvent } from 'react';
import { BookOpen, Database, Search, Waypoints } from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ClayButton } from '@/components/ui/ClayButton';
import { AppShellSkeleton } from '@/components/layout/AppShellSkeleton';
import { useModuleGuard } from '@/lib/useModuleGuard';
import type { Modo, Resultado } from '@/lib/consulta/busca';
import styles from './consulta.module.css';

const modos = [
  {
    valor: 'simples',
    nome: 'Busca simples',
    detalhe: 'Palavras, nomes e números de nota',
    Icone: Search,
  },
  {
    valor: 'semantica',
    nome: 'Busca semântica',
    detalhe: 'Significado da pergunta · embeddings',
    Icone: Waypoints,
  },
] as const;

export default function ConsultaPage() {
  const allowed = useModuleGuard('processador-nf');
  const [modo, setModo] = useState<Modo>('simples');
  const [pergunta, setPergunta] = useState('');
  const [resultado, setResultado] = useState<(Resultado & { pergunta: string }) | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!allowed) return <AppShellSkeleton />;

  async function consultar(e: FormEvent) {
    e.preventDefault();
    if (ocupado || pergunta.trim().length < 3) return;
    setOcupado(true);
    setErro('');
    setResultado(null);
    try {
      const response = await fetch('/api/consulta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo, pergunta: pergunta.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível consultar.');
      setResultado({ ...data, pergunta: pergunta.trim() });
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Sem conexão com o servidor.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className={styles.page}>
      <header className="page-title-group">
        <h1 className="page-title">Consulta financeira</h1>
        <p className="page-subtitle">
          Pergunte sobre as notas fiscais, parcelas e cadastros da sua organização.
        </p>
      </header>
      <form onSubmit={consultar} className={styles.card}>
        <fieldset className={styles.fieldset} disabled={ocupado}>
          <legend>Método de busca</legend>
          <div className={styles.choices}>
            {modos.map(({ valor, nome, detalhe, Icone }) => (
              <label key={valor} className={styles.choice}>
                <input
                  type="radio"
                  name="modo"
                  checked={modo === valor}
                  onChange={() => {
                    setModo(valor);
                    setErro('');
                    setResultado(null);
                  }}
                />
                <Icone size={20} aria-hidden="true" />
                <span>
                  <strong>{nome}</strong>
                  <small>{detalhe}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className={styles.label} htmlFor="pergunta">
          Sua pergunta
        </label>
        <textarea
          id="pergunta"
          value={pergunta}
          onChange={(e) => {
            setPergunta(e.target.value);
            setResultado(null);
            setErro('');
          }}
          rows={2}
          maxLength={600}
          minLength={3}
          required
          disabled={ocupado}
          placeholder={
            modo === 'simples'
              ? 'Ex.: Quais são as parcelas da NF 45892?'
              : 'Ex.: Que compra serviu para abastecer os tratores?'
          }
        />
        <ClayButton type="submit" disabled={pergunta.trim().length < 3} loading={ocupado}>
          {!ocupado && <Search size={16} />} {ocupado ? 'Consultando…' : 'Consultar'}
        </ClayButton>
      </form>
      {erro && (
        <p role="alert" className={styles.error}>
          {erro}
        </p>
      )}
      <div aria-live="polite" aria-busy={ocupado}>
        {resultado && (
          <section className={styles.card} aria-label="Resultado da consulta">
            <div className={styles.heading}>
              <BookOpen size={21} />
              <h2>Resposta da IA</h2>
            </div>
            <div className={styles.meta}>
              {modos.find((m) => m.valor === resultado.modo)?.nome}
              {resultado.modelo && ` · ${resultado.modelo}`}
            </div>
            <div className={styles.answer}>
              <Markdown
                skipHtml
                remarkPlugins={[remarkGfm]}
                disallowedElements={['img']}
                components={{
                  table: ({ children }) => (
                    <div className={styles.tableScroll}>
                      <table>{children}</table>
                    </div>
                  ),
                }}
              >
                {resultado.resposta}
              </Markdown>
            </div>
            <div className={styles.heading}>
              <Database size={16} />
              <h3>Fontes recuperadas ({resultado.fontes.length})</h3>
            </div>
            {resultado.fontes.length === 0 && <p>Nenhum registro correspondente.</p>}
            {resultado.fontes.map((f) => (
              <details key={f.id} className={styles.source}>
                <summary>
                  <code>{f.id}</code> {f.titulo}
                </summary>
                <p>{f.texto}</p>
              </details>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
