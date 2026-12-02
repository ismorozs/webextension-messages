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
  stop: (bothSides: boolean) => void;
  resume: (bothSides: boolean) => void;
}

export type IMessageActions = ((
  payload: unknown,
  tabId?: number,
) => Promise<unknown>) & {
  [key: string]: ((payload?: unknown, tabId?: number) => Promise<unknown>) | IControls;
} & IControls;

declare function setupCommunication(messagesNames: string[] | string, messagesId?: string): IMessageActions;
export default setupCommunication;