export type IMessage = {
  action: string;
  payload: string;
  resultId: string;
  isAnswer: boolean;
  tabId: number;
};

export type ITab = {
  url: string;
};

type IControls = {
  stop: (bothSides?: boolean) => void;
  resume: (bothSides?: boolean) => void;
};

export type IMessageActions = ((
  payload?: any,
  tabId?: number,
) => Promise<any>) & {
  [key: string]: (payload?: any, tabId?: number) => Promise<any>;
  $: IControls;
} & IControls;
