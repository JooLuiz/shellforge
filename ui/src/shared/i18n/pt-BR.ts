import type { AppTranslationDictionary } from "./types";

export const ptBrDictionary: AppTranslationDictionary = {
  menu: {
    file: "Arquivo",
    newCustomAction: "Nova Ação Personalizada",
    newScheduledTask: "Nova Tarefa Agendada",
    quit: "Sair",
    view: "Exibir",
    language: "Idioma",
    languageEnglish: "English",
    languagePortuguese: "Português (Brasil)",
    help: "Ajuda",
    website: "Site ShellForge",
    github: "Repositório GitHub",
  },
  app: {
    brandTitle: "ShellForge",
    loading: "Carregando gerenciador desktop...",
    failedToLoadConfig: "Falha ao carregar a configuração.",
    saving: "Salvando...",
    searchPredefined: "Buscar comandos predefinidos...",
    searchCustomActions: "Buscar ações personalizadas...",
    searchScheduledTasks: "Buscar tarefas agendadas...",
    newAction: "Nova Ação",
    newSchedule: "Novo Agendamento",
    bridgeUnavailable:
      "Bridge desktop indisponível (window.api). Reinicie o app após reconstruir a UI.",
    unknownLoadError: "Erro de carregamento desconhecido",
    unknownSaveError: "Erro de salvamento desconhecido",
    unknownScheduledTasksLoadError: "Erro de carregamento de tarefas agendadas desconhecido",
    regenerateProfileFailed: "Não foi possível regenerar o bloco do profile.",
  },
  tabs: {
    predefined: "Comandos Predefinidos",
    custom: "Ações Personalizadas",
    scheduled: "Tarefas Agendadas",
    predefinedTitle: "Comandos Predefinidos",
    customTitle: "Ações Personalizadas",
    scheduledTitle: "Tarefas Agendadas",
    predefinedDescription:
      "Lista de comandos predefinidos para melhorar a experiência ao usar o Windows no CLI.",
    customDescription: "Lista de ações personalizadas configuráveis.",
    scheduledDescription: "Lista de tarefas a serem executadas em momentos predefinidos.",
  },
  profileHealth: {
    title: "O profile do PowerShell precisa de atenção",
    profilePathLabel: "Caminho do profile:",
    regenerateProfileBlock: "Regenerar bloco do profile",
    openProfileFolder: "Abrir pasta do profile",
    issues: {
      profilePathUnresolved: {
        message: "Não foi possível resolver o caminho do profile do PowerShell.",
        remediation:
          "Reinicie o ShellForge. Se o problema persistir, abra o PowerShell manualmente e confirme que $PROFILE.CurrentUserCurrentHost resolve para um caminho válido.",
      },
      profileDirectoryNotWritable: {
        message: "O ShellForge não pode escrever na pasta do profile.",
        remediation:
          "Corrija permissões da pasta, remova somente leitura ou resolva restrições de OneDrive/sincronização na pasta Documents.",
      },
      profileFileNotWritable: {
        message: "O ShellForge não pode atualizar o arquivo de profile do PowerShell.",
        remediation:
          "Remova o atributo somente leitura do arquivo de profile ou ajuste permissões para sua conta poder editá-lo.",
      },
      executionPolicyRestricted: {
        message:
          "A política de execução do PowerShell (CurrentUser) está restrita e pode bloquear scripts do profile.",
        remediation:
          "Execute no PowerShell: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned. Isso permite carregar scripts locais do profile (incluindo aliases do ShellForge).",
      },
      managedBlockMissing: {
        message: "O bloco gerenciado do ShellForge está ausente no seu profile do PowerShell.",
        remediation:
          "Clique em Regenerar bloco do profile abaixo para gravar o bloco do ShellForge no seu profile.",
      },
    },
  },
  profileSync: {
    statusLabel: "Status de sincronização do profile do PowerShell",
    phases: {
      checking: "Verificando profile…",
      synced: "Profile sincronizado",
      outOfSync: "Profile dessincronizado",
      pending: "Sincronização pendente",
      syncing: "Sincronizando profile…",
      failed: "Falha ao sincronizar profile",
    },
    syncNow: "Sincronizar agora",
    retry: "Tentar novamente",
    failedTitle: "Falha ao sincronizar o profile do PowerShell",
    failedConfigSaved:
      "Suas alterações foram salvas no ShellForge, mas os aliases do seu profile do PowerShell não foram atualizados. Corrija o problema e tente novamente.",
  },
  footer: {
    copyright: "© 2024–2026 ShellForge. Todos os direitos reservados. Desenvolvido por Joao Luiz de Castro",
    themeLight: "Claro",
    themeDark: "Escuro",
    themeToggleLabel: "Alternar tema",
  },
  predefinedCommands: {
    filtersToolbarLabel: "Filtros de comandos predefinidos",
  },
  customActions: {
    noActions: 'Nenhuma ação personalizada ainda. Use "Nova Ação" para criar uma.',
    noSearchResults: "Nenhuma ação personalizada corresponde à busca ou ao filtro atual.",
    favoriteAdd: "Adicionar aos favoritos",
    favoriteRemove: "Remover dos favoritos",
    filters: {
      toolbarLabel: "Filtros de ações personalizadas",
      all: "Todas",
      cliOnly: "Disponíveis no CLI",
      notCli: "Fora do CLI",
    },
    groups: {
      ungrouped: "Sem grupo",
      fieldLabel: "Grupo",
      placeholder: "Nenhum grupo",
      expand: "Expandir grupo",
      collapse: "Recolher grupo",
      count: "Ações: {count}",
    },
  },
  scheduledTasks: {
    noSearchResults: "Nenhuma tarefa agendada corresponde à busca atual.",
    privileges: {
      title: "Privilégios de administrador necessários",
      message:
        "O ShellForge não pode ativar ou desativar tarefas agendadas do Windows enquanto estiver em execução sem privilégios de administrador.",
      remediation:
        "Feche o ShellForge, clique com o botão direito no atalho ou executável do app e selecione Executar como administrador.",
      toggleError:
        "Privilégios de administrador são necessários para ativar ou desativar tarefas agendadas do Windows. Reinicie o ShellForge como administrador.",
    },
    invalidActionName:
      "O nome da tarefa deve usar apenas letras ASCII, números, espaços, hífens e underscores.",
    toggleFailed: "Falha ao atualizar a tarefa agendada. Verifique o nome da tarefa e tente novamente.",
    toggleRegistrationFailed:
      "A tarefa agendada do Windows não foi registrada. Renomeie a tarefa para usar apenas caracteres ASCII e tente novamente.",
    registration: {
      notRegistered: "Não registrada",
      notRegisteredHint:
        "Esta tarefa não está no Agendador de Tarefas do Windows, então não é executada. Ative-a para registrá-la.",
      disabled: "Desativada no Agendador de Tarefas",
      disabledHint:
        "A tarefa está registrada, mas desativada no Agendador de Tarefas do Windows, então não é executada. Desative e ative de novo aqui para registrá-la ativada.",
      unknown: "Status desconhecido",
      unknownHint: "O ShellForge não conseguiu verificar esta tarefa no Agendador de Tarefas do Windows.",
    },
    registryError:
      "Não foi possível ler o Agendador de Tarefas do Windows, então os status de registro são desconhecidos. Use Atualizar para tentar de novo.",
    refresh: "Atualizar",
    refreshing: "Atualizando...",
    unregisterOnDelete: {
      label: "Também remover do Agendador de Tarefas do Windows",
      keepWarning:
        "Se você excluir apenas o script, a tarefa do Windows continua sendo executada e aparece em Tarefas do Windows sem script do ShellForge.",
      adminRequired:
        "Execute o ShellForge como administrador para removê-la do Agendador de Tarefas. Excluir apenas o script deixa a tarefa do Windows em execução.",
      unknownStatus:
        "Não foi possível consultar o Agendador de Tarefas. Se esta tarefa estiver registrada lá, ela também será removida.",
    },
    leftovers: {
      title: "Tarefas do Windows sem script do ShellForge",
      description:
        "Estas tarefas foram registradas por um script de configuração do ShellForge que não existe mais. Elas continuam sendo executadas no horário agendado.",
      state: "Estado: {state}",
      command: "Comando:",
      remove: "Remover do Agendador de Tarefas",
      adminRequired: "Execute o ShellForge como administrador para remover estas tarefas.",
    },
    unregisterAdminRequired:
      "Privilégios de administrador são necessários para remover tarefas agendadas do Windows. Reinicie o ShellForge como administrador.",
    unregisterStillRegistered:
      "A tarefa ainda está registrada no Agendador de Tarefas do Windows. Verifique se o ShellForge está em execução como administrador e tente novamente.",
  },
  deleteConfirm: {
    cancel: "Cancelar",
    confirm: "Excluir",
    deleting: "Excluindo...",
    customAction: {
      title: "Excluir ação {itemName}?",
      description:
        "Isso remove permanentemente a ação da sua configuração. Esta ação não pode ser desfeita.",
    },
    scheduledTask: {
      title: "Excluir tarefa agendada {itemName}?",
      description:
        "Isso remove permanentemente o arquivo da tarefa agendada. Esta ação não pode ser desfeita.",
    },
    leftoverScheduledTask: {
      title: "Remover a tarefa do Windows {itemName}?",
      description:
        "Isso cancela o registro da tarefa no Agendador de Tarefas do Windows, então ela deixa de ser executada. Esta ação não pode ser desfeita.",
      confirm: "Remover",
      deleting: "Removendo...",
    },
  },
};
