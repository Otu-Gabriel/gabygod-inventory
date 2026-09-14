type CategoryNameSource = {
  category: string;
  categoryId?: string | null;
  categoryRecord?: { id?: string; name: string } | null;
};

export const productCategoryInclude = {
  categoryRecord: {
    select: { id: true, name: true },
  },
} as const;

export function liveProductCategoryName(product: CategoryNameSource) {
  return product.categoryRecord?.name || product.category;
}

export function withLiveProductCategory<T extends CategoryNameSource>(product: T) {
  const { categoryRecord, ...rest } = product;
  return {
    ...rest,
    category: liveProductCategoryName(product),
    categoryId: product.categoryId ?? categoryRecord?.id ?? null,
  };
}
