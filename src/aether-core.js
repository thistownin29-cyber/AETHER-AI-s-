import {config} from "./config.js";
import {createAetherCoreClient} from "./aether-core-client.js";

const client=createAetherCoreClient(config);
export const aetherCoreStatus=client.status;
export const probeAetherCore=client.probe;
export const listAetherModels=client.listModels;
export const requestAetherCore=(messages,model)=>client.request(messages,model);
export const testAetherCore=client.test;
