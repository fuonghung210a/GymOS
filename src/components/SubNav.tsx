import { NavLink } from 'react-router';

/** Các màn con của một trang. Mỗi màn có địa chỉ riêng nên nút quay lại và đánh dấu trang vẫn đúng. */
export const SubNav = ({
  label,
  items,
}: {
  label: string;
  items: readonly (readonly [path: string, label: string])[];
}) => (
  <nav className="subnav" aria-label={label}>
    {items.map(([path, name]) => (
      <NavLink key={path} to={path} end>
        {name}
      </NavLink>
    ))}
  </nav>
);
