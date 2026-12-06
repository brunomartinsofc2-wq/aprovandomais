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
          Nesta versão do APROVA, sua conta, sessões de estudo, fotos, dúvidas e materiais ficam salvos localmente no navegador deste dispositivo. Não enviamos seus dados a terceiros.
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
          <li>Excluir sua conta definitivamente, removendo perfil, registros, curtidas, respostas e salvamentos.</li>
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
          Como o armazenamento é local no navegador, limpar os dados do site apaga suas contas neste aparelho e não há sincronização entre dispositivos. A recuperação de senha funciona em modo demonstração local até a ativação de contas na nuvem.
        </p>
      </section>
    </div>
  );
}