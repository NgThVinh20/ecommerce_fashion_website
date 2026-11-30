// Danh mục sàn, phần công khai: khách và shop xem cây danh mục để chọn khi tạo sản phẩm.
// Phần admin (thêm, sửa, xóa) nằm ở admin/admin-categories.service.ts
import { Category } from "@prisma/client";
import { prisma } from "../../lib/prisma";

type CategoryNode = Category & {children: CategoryNode[]};

export async function getTree(){
  const all = await prisma.category.findMany({orderBy: {category_name: "asc" },
  })
  
  const map = new Map<number, CategoryNode>();
  all.forEach((c) => map.set(c.id_category, {...c, children: []}));
  const roots: CategoryNode[] = []; // Danh sách các danh mục gốc 
  for (const node of map.values()){
    if(node.id_categories_parent) map.get(node.id_categories_parent)?.children.push(node); // Nếu có danh mục cha, thêm vào danh sách con của danh mục cha
    else roots.push(node);
  }
  return roots;
}
