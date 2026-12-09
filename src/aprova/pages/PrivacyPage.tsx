import type { ReactElement } from "react";

import { Icon } from "../icons";
import { useAprova } from "../store";

export function PrivacyPage(): ReactElement {
  const { me, navigate } = useAprova();

  const goBack = (): void => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigate(me === undefined ? "#cadastro" : "#configuracoes");
    }
  };

  return (
    <div className="stack lg" style={{ maxWidth: 780, margin: me === undefined ? "32px auto" : "0 auto", padding: me === undefined ? "0 16px 48px" : 0 }}>
      <div>
        <button type="button" className="link" onClick={goBack}>
          ← Voltar
        </button>
      </div>
      <div className="page-head">
        <div>
          <h1>Política de Privacidade e Termos de Uso</h1>
          <p>Como seus dados funcionam no APROVA e as regras de convivência da comunidade.</p>
        </div>
      </div>

      <section className="card stack">
        <h2><Icon name="shield" /> 1. Armazenamento e privacidade</h2>
        <p>
          Guardamos na nuvem (Lovable Cloud) seu e-mail, nome, nome de usuário, bio, foto de perfil, metas, data da prova, preferências, sessões e cronômetro de estudo, progresso, publicações, perguntas e biblioteca. Esses dados têm acesso privado por conta. Fotos são guardadas em armazenamento privado e exibidas por links temporários. Senhas são protegidas pelo serviço de autenticação e nunca são copiadas para os registros de estudo. Se você entrar com Google, recebemos também o nome e o e-mail da sua conta Google. Não vendemos seus dados.
        </p>
        <p>
          <b>Mensagens:</b> as mensagens entre perfis, os vínculos de seguir e os bloqueios usados por elas ficam guardados na nuvem para chegarem à outra pessoa em qualquer dispositivo. Só quem se segue mutuamente troca mensagens, e quem enviou pode apagar as próprias mensagens. Ao excluir sua conta, suas mensagens, vínculos e bloqueios são removidos.
        </p>
        <p>
          Estudos, perguntas, publicações e materiais são <b>privados para sua conta</b>, inclusive registros anteriormente marcados como públicos. As mensagens mantêm seu acesso exclusivo aos participantes. Não importamos dados de demonstração nem dados pertencentes a outras contas.
        </p>
      </section>

      <section className="card stack">
        <h2><Icon name="lock" /> 2. Seus direitos sobre os dados</h2>
        <ul style={{ paddingLeft: 20, margin: 0, display: "grid", gap: 6 }}>
          <li>Exportar uma cópia dos seus dados em JSON a qualquer momento em Configurações.</li>
          <li>Editar ou excluir qualquer registro, dúvida, comentário ou material que você criou.</li>
          <li>Excluir sua conta definitivamente em Configurações, removendo seu login, perfil, fotos e dados pessoais na nuvem.</li>
        </ul>
      </section>

      <section className="card stack">
        <h2><Icon name="users" /> 3. Convivência e moderação</h2>
        <p>
          O APROVA é um espaço de estudo respeitoso voltado a estudantes adultos. Não são permitidos ofensas, assédio, spam, conteúdo impróprio ou fraude no ranking.
        </p>
        <p>
          Você pode <b>denunciar</b> publicações, comentários, dúvidas, respostas ou perfis, <b>silenciar</b> alguém para ocultar do seu feed e <b>bloquear</b> usuários para cortar qualquer interação nos dois sentidos.
        </p>
      </section>

      <section className="card stack">
        <h2><Icon name="info" /> 4. Limitações atuais</h2>
        <p className="muted">
          Você precisa de conexão para salvar alterações. Ao entrar, seus dados são carregados da nuvem; limpar o navegador não apaga o conteúdo já salvo. Os registros locais associados à mesma conta são transferidos no primeiro acesso, sem importar contas de demonstração. Se houver falha ao salvar ou alterações simultâneas em outro dispositivo, avisamos e não substituímos silenciosamente seus dados. Perguntas e materiais privados não são compartilhados na comunidade.
        </p>
      </section>
    </div>
  );
}