/**
 * Anything this library refuses is a defect in the input, not a health outcome. Keeping these out
 * of the status enum means a consumer never has to handle a sixth pseudo-status, and the classifier
 * stays free of defensive branches.
 *
 * They share a base class so a controller can map the whole family to a 400 in one catch, while a
 * background job can still tell an operator mistake from a broken price feed.
 */
export class CollateralHealthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class InvalidAssetError extends CollateralHealthError {}

export class InvalidAmountError extends CollateralHealthError {}

export class InvalidPriceError extends CollateralHealthError {}

export class InvalidLtvError extends CollateralHealthError {}

/** The price does not convert the collateral into the asset the requirement is denominated in. */
export class AssetMismatchError extends CollateralHealthError {}
