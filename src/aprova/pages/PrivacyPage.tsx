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
          Para criar e proteger sua conta, guardamos na nuvem (Lovable Cloud) seu e-mail, nome, nome de usuário, bio, foto de perfil, metas, data da prova e preferências. Se você entrar com Google, recebemos também o nome e o e-mail da sua conta Google. Sessões de estudo, publicações, dúvidas, materiais e fotos ficam salvos apenas no navegador deste dispositivo. Não vendemos seus dados.
        </p>
        <p>
          <b>Mensagens:</b> as mensagens entre perfis, os vínculos de seguir e os bloqueios usados por elas ficam guardados na nuvem para chegarem à outra pessoa em qualquer dispositivo. Só quem se segue mutuamente troca mensagens, e quem enviou pode apagar as próprias mensagens. Ao excluir sua conta, suas mensagens, vínculos e bloqueios são removidos.
        </p>
        <p>
          Novos registros de estudo começam como <b>privados por padrão</b>. Você decide individualmente o que publicar no seu perfil e pode alterar a visibilidade do perfil entre <b>Todos</b>, <b>Só seguidores</b> (com aprovação de pedidos) ou <b>Só eu</b>.
        </p>
      </section>

      <section className="card stack">
        <h2><Icon name="lock" /> 2. Seus direitos sobre os dados</h2>
        <ul style={{ paddingLeft: 20, margin: 0, display: "grid", gap: 6 }}>
          <li>Exportar uma cópia dos seus dados em JSON a qualquer momento em Configurações.</li>
          <li>Editar ou excluir qualquer registro, dúvida, comentário ou material que você criou.</li>
          <li>Excluir sua conta definitivamente em Configurações, removendo seu login, perfil na nuvem e os dados salvos neste dispositivo (registros, curtidas, respostas e salvamentos).</li>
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
          Sessões de estudo, publicações e fotos ainda não são sincronizadas entre dispositivos: limpar os dados do site apaga esse conteúdo neste aparelho, e a comunidade e o ranking mostram apenas dados deste navegador. Seu login e perfil são guardados na nuvem, e a recuperação de senha é feita por e-mail.
        </p>
      </section>
    </div>
  );
}