// Client-safe projections of verified, owner-scoped cover inventory.
export type CoverSource={
 id:string;title:string;width:number;height:number;pageCount:number;purpose:string;
 pages:{number:number;kind:string}[];available:boolean;current:boolean;
 printEligible:boolean;marketingEligible:boolean;reason:string|null;sha256:string|null;createdAt:string;
};
export type CoverArtifact={
 id:string;kind:string;name:string;bytes:number;sha256:string;available:boolean;
 createdAt:string;revision:string|null;interiorHash:string|null;
};
export type InventoryPage<T>={items:T[];total:number;page:number;pageSize:number;pages:number};
