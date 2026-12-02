import type { IMessageActions } from "./types/types";
declare function setupCommunication(actions: string[] | string, id?: string): IMessageActions;
export default setupCommunication;
