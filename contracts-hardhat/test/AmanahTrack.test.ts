import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";

function bigIntSqrt(value: bigint): bigint {
  if (value < 0n) throw new Error("Square root of negative numbers is not supported");
  if (value < 2n) return value;
  let x0 = value / 2n;
  let x1 = (x0 + value / x0) / 2n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + value / x0) / 2n;
  }
  return x0;
}

describe("AmanahTrack Smart Contract Suite", function () {
  const GAZA_TITLE = "Bantuan Kemanusiaan Gaza";
  const MILESTONE_TITLES = [
    "Paket Pangan Darurat Tahap 1",
    "Obat-obatan & Peralatan Medis",
    "Air Bersih & Sanitasi Pengungsi",
  ];
  const ONE_MILLI = ethers.parseEther("0.001");
  const TWO_MILLI = ethers.parseEther("0.002");
  const THREE_MILLI = ethers.parseEther("0.003");
  const FOUR_MILLI = ethers.parseEther("0.004");
  const FIVE_MILLI = ethers.parseEther("0.005");
  const TWELVE_MILLI = ethers.parseEther("0.012");

  const PROOF_HASH_1 = ethers.sha256(ethers.toUtf8Bytes("kuitansi-gaza-tahap-1.pdf"));
  const PROOF_HASH_2 = ethers.sha256(ethers.toUtf8Bytes("kuitansi-gaza-tahap-1-revisi.pdf"));
  const PROOF_HASH_3 = ethers.sha256(ethers.toUtf8Bytes("kuitansi-gaza-tahap-2.pdf"));
  const PROOF_HASH_4 = ethers.sha256(ethers.toUtf8Bytes("kuitansi-gaza-tahap-3.pdf"));

  async function deployFixture() {
    const [creator, donor1, donor2, donor3, whale, outsider] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("AmanahTrack");
    const amanah = await Factory.deploy();
    await amanah.waitForDeployment();
    return { amanah, creator, donor1, donor2, donor3, whale, outsider };
  }

  it("1. Should create flagship 'Bantuan Kemanusiaan Gaza' campaign with 3 valid milestones", async function () {
    const { amanah, creator } = await deployFixture();
    const duration = 7 * 24 * 3600;
    const amounts = [FOUR_MILLI, FOUR_MILLI, FOUR_MILLI];

    const tx = await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, TWELVE_MILLI, duration, MILESTONE_TITLES, amounts);
    await expect(tx).to.emit(amanah, "CampaignCreated");

    expect(await amanah.campaignCount()).to.equal(1n);

    const c = await amanah.getCampaign(0);
    expect(c.creator).to.equal(creator.address);
    expect(c.title).to.equal(GAZA_TITLE);
    expect(c.category).to.equal(0);
    expect(c.status).to.equal(0); // Active
    expect(c.milestoneCount).to.equal(3);
    expect(c.targetAmount).to.equal(TWELVE_MILLI);
    expect(c.totalRaised).to.equal(0n);
    expect(c.releasedMilestones).to.equal(0);
    expect(c.totalQuadraticWeight).to.equal(0n);

    for (let i = 0; i < 3; i++) {
      const m = await amanah.getMilestone(0, i);
      expect(m.title).to.equal(MILESTONE_TITLES[i]);
      expect(m.amount).to.equal(FOUR_MILLI);
      expect(m.status).to.equal(0); // Pending
      expect(m.proposalNonce).to.equal(0n);
    }
  });

  it("2. Should revert createCampaign when milestone allocation sum != targetAmount", async function () {
    const { amanah, creator } = await deployFixture();
    const wrongAmounts = [FOUR_MILLI, FOUR_MILLI, THREE_MILLI]; // 0.011 != 0.012 ETH

    await expect(
      amanah
        .connect(creator)
        .createCampaign(GAZA_TITLE, 0, TWELVE_MILLI, 3600, MILESTONE_TITLES, wrongAmounts)
    ).to.be.revertedWithCustomError(amanah, "MilestoneSumMismatch");
  });

  it("3. Should handle multi-donor small donations and update O(1) totalQuadraticWeight accurately on repeat donations", async function () {
    const { amanah, creator, donor1, donor2 } = await deployFixture();
    await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, TWELVE_MILLI, 3600, MILESTONE_TITLES, [
        FOUR_MILLI,
        FOUR_MILLI,
        FOUR_MILLI,
      ]);

    await expect(amanah.connect(donor1).donate(0, { value: ONE_MILLI }))
      .to.emit(amanah, "Donated")
      .withArgs(0n, donor1.address, ONE_MILLI, bigIntSqrt(ONE_MILLI));

    // Donor1 donates a second time (0.001 + 0.003 = 0.004 ETH)
    const expectedDonor1NewWeight = bigIntSqrt(FOUR_MILLI);
    await expect(amanah.connect(donor1).donate(0, { value: THREE_MILLI }))
      .to.emit(amanah, "Donated")
      .withArgs(0n, donor1.address, THREE_MILLI, expectedDonor1NewWeight);

    // Donor2 donates 0.002 ETH
    await amanah.connect(donor2).donate(0, { value: TWO_MILLI });

    const expectedTotalWeight = bigIntSqrt(FOUR_MILLI) + bigIntSqrt(TWO_MILLI);
    const campaign = await amanah.getCampaign(0);
    expect(campaign.totalRaised).to.equal(FOUR_MILLI + TWO_MILLI);
    expect(campaign.totalQuadraticWeight).to.equal(expectedTotalWeight);
    expect(await amanah.getDonorWeight(0, donor1.address)).to.equal(expectedDonor1NewWeight);
  });

  it("4. Should prove anti-whale Quadratic Voting: 3 small donors (0.001 ETH each) beat 1 whale (0.005 ETH)", async function () {
    const { amanah, creator, donor1, donor2, donor3, whale } = await deployFixture();
    const target = ethers.parseEther("0.008");
    await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, target, 3600, ["Tahap 1"], [target]);

    await amanah.connect(donor1).donate(0, { value: ONE_MILLI });
    await amanah.connect(donor2).donate(0, { value: ONE_MILLI });
    await amanah.connect(donor3).donate(0, { value: ONE_MILLI });
    await amanah.connect(whale).donate(0, { value: FIVE_MILLI });

    await amanah.connect(creator).proposeMilestone(0, 0, PROOF_HASH_1);

    // Whale votes AGAINST, 3 small donors vote FOR
    await amanah.connect(whale).voteMilestone(0, 0, false);
    await amanah.connect(donor1).voteMilestone(0, 0, true);
    await amanah.connect(donor2).voteMilestone(0, 0, true);
    await amanah.connect(donor3).voteMilestone(0, 0, true);

    const milestone = await amanah.getMilestone(0, 0);
    const smallSum = 3n * bigIntSqrt(ONE_MILLI);
    const whaleWeight = bigIntSqrt(FIVE_MILLI);

    expect(milestone.votesFor).to.equal(smallSum);
    expect(milestone.votesAgainst).to.equal(whaleWeight);
    expect(smallSum).to.be.greaterThan(whaleWeight);

    await expect(amanah.releaseMilestone(0, 0)).to.emit(amanah, "MilestoneReleased");
  });

  it("5. Should revert proposeMilestone when called by non-creator", async function () {
    const { amanah, creator, donor1, outsider } = await deployFixture();
    await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, FIVE_MILLI, 3600, ["Tahap 1"], [FIVE_MILLI]);
    await amanah.connect(donor1).donate(0, { value: FIVE_MILLI });

    await expect(
      amanah.connect(outsider).proposeMilestone(0, 0, PROOF_HASH_1)
    ).to.be.revertedWithCustomError(amanah, "UnauthorizedCreator");
  });

  it("6. Should revert proposeMilestone before campaign targetAmount is reached", async function () {
    const { amanah, creator, donor1 } = await deployFixture();
    await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, FIVE_MILLI, 3600, ["Tahap 1"], [FIVE_MILLI]);
    await amanah.connect(donor1).donate(0, { value: TWO_MILLI });

    await expect(
      amanah.connect(creator).proposeMilestone(0, 0, PROOF_HASH_1)
    ).to.be.revertedWithCustomError(amanah, "TargetNotReached");
  });

  it("7. Should store SHA-256 bytes32 proofHash and emit MilestoneProposed event", async function () {
    const { amanah, creator, donor1 } = await deployFixture();
    await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, FIVE_MILLI, 3600, ["Tahap 1"], [FIVE_MILLI]);
    await amanah.connect(donor1).donate(0, { value: FIVE_MILLI });

    const tx = await amanah.connect(creator).proposeMilestone(0, 0, PROOF_HASH_1);
    const receipt = await tx.wait();
    const block = await ethers.provider.getBlock(receipt!.blockNumber);
    const expectedVotingDeadline = BigInt(block!.timestamp) + 3n * 24n * 3600n;

    await expect(tx)
      .to.emit(amanah, "MilestoneProposed")
      .withArgs(0n, 0n, 1n, PROOF_HASH_1, expectedVotingDeadline);

    const m = await amanah.getMilestone(0, 0);
    expect(m.proofHash).to.equal(PROOF_HASH_1);
    expect(m.status).to.equal(1); // Proposed
    expect(m.proposalNonce).to.equal(1n);
  });

  it("8. Should reject voteMilestone from non-donors and reject double-voting", async function () {
    const { amanah, creator, donor1, outsider } = await deployFixture();
    await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, FIVE_MILLI, 3600, ["Tahap 1"], [FIVE_MILLI]);
    await amanah.connect(donor1).donate(0, { value: FIVE_MILLI });
    await amanah.connect(creator).proposeMilestone(0, 0, PROOF_HASH_1);

    await expect(
      amanah.connect(outsider).voteMilestone(0, 0, true)
    ).to.be.revertedWithCustomError(amanah, "NotADonor");

    await amanah.connect(donor1).voteMilestone(0, 0, true);

    await expect(
      amanah.connect(donor1).voteMilestone(0, 0, true)
    ).to.be.revertedWithCustomError(amanah, "AlreadyVoted");
  });

  it("9. Should credit creator's pull-vault on releaseMilestone and complete campaign when all milestones released", async function () {
    const { amanah, creator, donor1, donor2 } = await deployFixture();
    const amounts = [FOUR_MILLI, FOUR_MILLI, FOUR_MILLI];
    await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, TWELVE_MILLI, 3600, MILESTONE_TITLES, amounts);

    await amanah.connect(donor1).donate(0, { value: FIVE_MILLI });
    await amanah.connect(donor2).donate(0, { value: FIVE_MILLI });
    await amanah.connect(creator).donate(0, { value: TWO_MILLI });

    const proofs = [PROOF_HASH_1, PROOF_HASH_3, PROOF_HASH_4];
    for (let i = 0; i < 3; i++) {
      await amanah.connect(creator).proposeMilestone(0, i, proofs[i]);
      await amanah.connect(donor1).voteMilestone(0, i, true);
      await amanah.connect(donor2).voteMilestone(0, i, true);

      const tx = await amanah.releaseMilestone(0, i);
      await expect(tx)
        .to.emit(amanah, "MilestoneReleased")
        .withArgs(0n, BigInt(i), creator.address, FOUR_MILLI);

      if (i === 2) {
        await expect(tx).to.emit(amanah, "CampaignCompleted").withArgs(0n);
      }
    }

    expect(await amanah.pendingWithdrawals(creator.address)).to.equal(TWELVE_MILLI);
    expect(await ethers.provider.getBalance(await amanah.getAddress())).to.equal(TWELVE_MILLI);

    const campaign = await amanah.getCampaign(0);
    expect(campaign.status).to.equal(1); // Completed
    expect(campaign.releasedMilestones).to.equal(3);
  });

  it("10. Should allow rejecting milestone and re-proposing with new proofHash (incrementing proposalNonce)", async function () {
    const { amanah, creator, donor1, donor2 } = await deployFixture();
    await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, FOUR_MILLI, 3600, ["Tahap 1"], [FOUR_MILLI]);

    await amanah.connect(donor1).donate(0, { value: TWO_MILLI });
    await amanah.connect(donor2).donate(0, { value: TWO_MILLI });

    await amanah.connect(creator).proposeMilestone(0, 0, PROOF_HASH_1);
    await amanah.connect(donor1).voteMilestone(0, 0, false);
    await amanah.connect(donor2).voteMilestone(0, 0, false);

    await expect(amanah.rejectMilestone(0, 0))
      .to.emit(amanah, "MilestoneRejected")
      .withArgs(0n, 0n, 1n);

    let m = await amanah.getMilestone(0, 0);
    expect(m.status).to.equal(3); // Rejected

    // Re-propose with updated proofHash
    await expect(amanah.connect(creator).proposeMilestone(0, 0, PROOF_HASH_2))
      .to.emit(amanah, "MilestoneProposed");

    m = await amanah.getMilestone(0, 0);
    expect(m.proposalNonce).to.equal(2n);
    expect(m.proofHash).to.equal(PROOF_HASH_2);
    expect(m.votesFor).to.equal(0n);
    expect(m.votesAgainst).to.equal(0n);

    // Same donors can vote cleanly in round 2
    expect(await amanah.hasVoted(0, 0, 2, donor1.address)).to.equal(false);
    await amanah.connect(donor1).voteMilestone(0, 0, true);
    await amanah.connect(donor2).voteMilestone(0, 0, true);
    await expect(amanah.releaseMilestone(0, 0)).to.emit(amanah, "MilestoneReleased");
  });

  it("11. Should allow creator to withdrawFunds() and reset pendingWithdrawals to 0", async function () {
    const { amanah, creator, donor1 } = await deployFixture();
    await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, FIVE_MILLI, 3600, ["Tahap 1"], [FIVE_MILLI]);
    await amanah.connect(donor1).donate(0, { value: FIVE_MILLI });
    await amanah.connect(creator).proposeMilestone(0, 0, PROOF_HASH_1);
    await amanah.connect(donor1).voteMilestone(0, 0, true);
    await amanah.releaseMilestone(0, 0);

    await expect(() => amanah.connect(creator).withdrawFunds()).to.changeEtherBalances(
      [amanah, creator],
      [-FIVE_MILLI, FIVE_MILLI]
    );

    expect(await amanah.pendingWithdrawals(creator.address)).to.equal(0n);

    await expect(amanah.connect(creator).withdrawFunds()).to.be.revertedWithCustomError(
      amanah,
      "NoPendingWithdrawal"
    );
  });

  it("12. Should process 100% claimRefund() after deadline when targetAmount is not reached", async function () {
    const { amanah, creator, donor1, donor2 } = await deployFixture();
    await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 1, TWELVE_MILLI, 120, MILESTONE_TITLES, [
        FOUR_MILLI,
        FOUR_MILLI,
        FOUR_MILLI,
      ]);

    await amanah.connect(donor1).donate(0, { value: THREE_MILLI });
    await amanah.connect(donor2).donate(0, { value: TWO_MILLI });

    await time.increase(121);

    await expect(amanah.connect(donor1).claimRefund(0))
      .to.emit(amanah, "CampaignFailed")
      .withArgs(0n)
      .and.to.emit(amanah, "RefundClaimed")
      .withArgs(0n, donor1.address, THREE_MILLI);

    expect(await amanah.donations(0, donor1.address)).to.equal(0n);
    expect(await amanah.pendingWithdrawals(donor1.address)).to.equal(THREE_MILLI);

    await expect(() => amanah.connect(donor1).withdrawFunds()).to.changeEtherBalances(
      [amanah, donor1],
      [-THREE_MILLI, THREE_MILLI]
    );
  });

  it("13. Should revert claimRefund() before deadline or if targetAmount is already met", async function () {
    const { amanah, creator, donor1 } = await deployFixture();
    await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 2, FIVE_MILLI, 120, ["Tahap 1"], [FIVE_MILLI]);
    await amanah.connect(donor1).donate(0, { value: TWO_MILLI });

    // Before deadline
    await expect(amanah.connect(donor1).claimRefund(0)).to.be.revertedWithCustomError(
      amanah,
      "RefundNotAvailable"
    );

    // Reach target before deadline, then advance past deadline
    await amanah.connect(donor1).donate(0, { value: THREE_MILLI });
    await time.increase(121);

    await expect(amanah.connect(donor1).claimRefund(0)).to.be.revertedWithCustomError(
      amanah,
      "RefundNotAvailable"
    );
  });

  it("14. Security Test SWC-107 (Reentrancy): ReentrancyAttacker cannot drain the vault via withdrawFunds()", async function () {
    const { amanah, creator, donor1 } = await deployFixture();
    await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, TWELVE_MILLI, 120, MILESTONE_TITLES, [
        FOUR_MILLI,
        FOUR_MILLI,
        FOUR_MILLI,
      ]);

    const AttackerFactory = await ethers.getContractFactory("ReentrancyAttacker");
    const attacker = await AttackerFactory.deploy(await amanah.getAddress());
    await attacker.waitForDeployment();

    await amanah.connect(donor1).donate(0, { value: FIVE_MILLI });
    await attacker.donateTo(0, { value: TWO_MILLI });

    await time.increase(121);
    await attacker.claimRefundFrom(0);

    // Trigger attack inside receive()
    await attacker.attackWithdraw();

    expect(await attacker.attackAttempted()).to.equal(true);
    expect(await attacker.reentrancyBlocked()).to.equal(true);
    expect(await attacker.reentrancySucceeded()).to.equal(false);

    // Attacker only received its own 0.002 ETH; honest donor's 0.005 ETH remains intact
    expect(await ethers.provider.getBalance(await attacker.getAddress())).to.equal(TWO_MILLI);
    expect(await ethers.provider.getBalance(await amanah.getAddress())).to.equal(FIVE_MILLI);

    // Honest donor can still claim & withdraw 0.005 ETH
    await amanah.connect(donor1).claimRefund(0);
    await expect(() => amanah.connect(donor1).withdrawFunds()).to.changeEtherBalances(
      [amanah, donor1],
      [-FIVE_MILLI, FIVE_MILLI]
    );
  });

  it("15. Security Test SWC-113 (DoS Failed Call): RejectEtherReceiver does not block releaseMilestone() or other donors", async function () {
    const { amanah, donor1, donor2 } = await deployFixture();
    const RejectFactory = await ethers.getContractFactory("RejectEtherReceiver");
    const rejectContract = await RejectFactory.deploy(await amanah.getAddress());
    await rejectContract.waitForDeployment();

    // Case A: RejectEtherReceiver is campaign creator
    await rejectContract.createCampaignAsContract(
      "Kampanye Medis Darurat",
      2,
      FIVE_MILLI,
      120,
      ["Alat Medis"],
      [FIVE_MILLI]
    );
    await amanah.connect(donor1).donate(0, { value: FIVE_MILLI });
    await rejectContract.proposeMilestoneAsContract(0, 0, PROOF_HASH_1);
    await amanah.connect(donor1).voteMilestone(0, 0, true);

    // releaseMilestone succeeds despite creator rejecting ETH
    await expect(amanah.releaseMilestone(0, 0)).to.emit(amanah, "MilestoneReleased");
    expect(await amanah.pendingWithdrawals(await rejectContract.getAddress())).to.equal(
      FIVE_MILLI
    );

    // Case B: RejectEtherReceiver is a donor in a failing campaign alongside donor2
    await amanah
      .connect(donor2)
      .createCampaign("Kampanye Pendidikan", 3, TWELVE_MILLI, 120, MILESTONE_TITLES, [
        FOUR_MILLI,
        FOUR_MILLI,
        FOUR_MILLI,
      ]);
    await rejectContract.donateAsContract(1, { value: TWO_MILLI });
    await amanah.connect(donor2).donate(1, { value: THREE_MILLI });

    await time.increase(121);

    await rejectContract.claimRefundAsContract(1);
    await amanah.connect(donor2).claimRefund(1);

    // Normal donor2 withdraws cleanly without being blocked by rejectContract
    await expect(() => amanah.connect(donor2).withdrawFunds()).to.changeEtherBalances(
      [amanah, donor2],
      [-THREE_MILLI, THREE_MILLI]
    );
  });

  it("16. Gas Benchmark Test: AmanahTrack outperforms AmanahTrackNaive on createCampaign, donate, and proposeMilestone", async function () {
    const { amanah, creator, donor1 } = await deployFixture();
    const NaiveFactory = await ethers.getContractFactory("AmanahTrackNaive");
    const naive = await NaiveFactory.deploy();
    await naive.waitForDeployment();

    const amounts = [FOUR_MILLI, FOUR_MILLI, FOUR_MILLI];
    const proofStr =
      "0x" + Buffer.from("kuitansi-gaza-tahap-1.pdf").toString("hex").padEnd(64, "0");

    // 1) createCampaign
    const optCreateTx = await amanah
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, TWELVE_MILLI, 3600, MILESTONE_TITLES, amounts);
    const optCreateGas = (await optCreateTx.wait())!.gasUsed;

    const naiveCreateTx = await naive
      .connect(creator)
      .createCampaign(GAZA_TITLE, 0, TWELVE_MILLI, 3600, MILESTONE_TITLES, amounts);
    const naiveCreateGas = (await naiveCreateTx.wait())!.gasUsed;

    // 2) donate
    const optDonateTx = await amanah.connect(donor1).donate(0, { value: TWELVE_MILLI });
    const optDonateGas = (await optDonateTx.wait())!.gasUsed;

    const naiveDonateTx = await naive.connect(donor1).donate(0, { value: TWELVE_MILLI });
    const naiveDonateGas = (await naiveDonateTx.wait())!.gasUsed;

    // 3) proposeMilestone
    const optProposeTx = await amanah.connect(creator).proposeMilestone(0, 0, PROOF_HASH_1);
    const optProposeGas = (await optProposeTx.wait())!.gasUsed;

    const naiveProposeTx = await naive.connect(creator).proposeMilestone(0, 0, proofStr);
    const naiveProposeGas = (await naiveProposeTx.wait())!.gasUsed;

    console.log("\n=== Gas Benchmark: AmanahTrack vs AmanahTrackNaive ===");
    console.log(
      `createCampaign  -> AmanahTrack: ${optCreateGas} | Naive: ${naiveCreateGas} | Saved: ${naiveCreateGas - optCreateGas}`
    );
    console.log(
      `donate          -> AmanahTrack: ${optDonateGas} | Naive: ${naiveDonateGas} | Saved: ${naiveDonateGas - optDonateGas}`
    );
    console.log(
      `proposeMilestone-> AmanahTrack: ${optProposeGas} | Naive: ${naiveProposeGas} | Saved: ${naiveProposeGas - optProposeGas}\n`
    );

    expect(optCreateGas).to.be.lessThan(naiveCreateGas);
    expect(optDonateGas).to.be.lessThan(naiveDonateGas);
    expect(optProposeGas).to.be.lessThan(naiveProposeGas);
  });
});
