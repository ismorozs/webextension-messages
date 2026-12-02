type IMessage = {
  action: string;
  payload: string;
  resultId: string;
  isAnswer: boolean;
  tabId: number;
}

type ITab = {
  url: string;
}