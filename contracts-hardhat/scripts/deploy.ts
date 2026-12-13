import { artifacts, ethers, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main(): Promise<void> {
  console.log(`Deploying AmanahTrack to network: ${network.name}...`);

  const AmanahTrackFactory = await ethers.getContractFactory("AmanahTrack");
  const amanah = await AmanahTrackFactory.deploy();
  await amanah.waitForDeployment();

  const address = await amanah.getAddress();
  const deployTx = amanah.deploymentTransaction();
  const confirmations = network.name === "hardhat" ? 1 : 5;

  console.log(`Waiting for ${confirmations} block confirmation(s)...`);
  const receipt = deployTx ? await deployTx.wait(confirmations) : null;

  const deployTxHash = deployTx ? deployTx.hash : "";
  const gasUsed = receipt ? receipt.gasUsed.toString() : "0";

  console.log("--------------------------------------------------");
  console.log(`Contract Address : ${address}`);
  console.log(`Deploy Tx Hash   : ${deployTxHash}`);
  console.log(`Gas Used         : ${gasUsed}`);
  console.log("--------------------------------------------------");

  const artifact = await artifacts.readArtifact("AmanahTrack");
  const outPath = path.resolve(__dirname, "../../docs/deployed-sepolia.json");

  const payload = {
    network: network.name,
    chainId: Number((await ethers.provider.getNetwork()).chainId) || 11155111,
    address,
    deployTxHash,
    gasUsed,
    deployedAt: new Date().toISOString(),
    abi: artifact.abi,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n", "utf-8");
  console.log(`Exported deployment artifact to: ${outPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
