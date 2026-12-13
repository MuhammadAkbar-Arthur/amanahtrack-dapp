import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

interface DeployedArtifact {
  network: string;
  chainId: number;
  address: string;
  abi: unknown[];
}

async function main(): Promise<void> {
  const deployedPath = path.resolve(__dirname, "../../docs/deployed-sepolia.json");
  if (!fs.existsSync(deployedPath)) {
    throw new Error(
      `Deployment file not found at ${deployedPath}. Run scripts/deploy.ts first.`
    );
  }

  const deployed = JSON.parse(
    fs.readFileSync(deployedPath, "utf-8")
  ) as DeployedArtifact;

  if (!deployed.address) {
    throw new Error("Contract address missing in docs/deployed-sepolia.json.");
  }

  console.log(`Connecting to AmanahTrack at ${deployed.address}...`);
  const amanah = await ethers.getContractAt("AmanahTrack", deployed.address);

  const title = "Bantuan Kemanusiaan Darurat Gaza - Paket Pangan & Medis";
  const category = 0; // Kemanusiaan / Gaza
  const targetAmount = ethers.parseEther("0.006");
  const durationSeconds = 30 * 24 * 60 * 60; // 30 days
  const milestoneTitles = [
    "Pengadaan Paket Pangan Pokok",
    "Obat-obatan & Perlengkapan Medis Darurat",
    "Distribusi Air Bersih & Sanitasi",
  ];
  const milestoneAmounts = [
    ethers.parseEther("0.002"),
    ethers.parseEther("0.002"),
    ethers.parseEther("0.002"),
  ];

  const tx = await amanah.createCampaign(
    title,
    category,
    targetAmount,
    durationSeconds,
    milestoneTitles,
    milestoneAmounts
  );

  console.log(`Transaction submitted: ${tx.hash}. Waiting for confirmation...`);
  const receipt = await tx.wait();

  let campaignId: string | null = null;
  if (receipt) {
    for (const log of receipt.logs) {
      try {
        const parsed = amanah.interface.parseLog({
          topics: log.topics as string[],
          data: log.data,
        });
        if (parsed && parsed.name === "CampaignCreated") {
          campaignId = parsed.args.campaignId.toString();
          break;
        }
      } catch {
        // Ignore unrelated logs
      }
    }
  }

  if (campaignId === null) {
    const count = await amanah.campaignCount();
    campaignId = (count - 1n).toString();
  }

  console.log("--------------------------------------------------");
  console.log(`Flagship Campaign Seeded!`);
  console.log(`campaignId : ${campaignId}`);
  console.log(`txHash     : ${tx.hash}`);
  console.log("--------------------------------------------------");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
