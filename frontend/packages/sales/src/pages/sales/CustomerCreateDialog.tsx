import { useId, useRef, useState, type FormEvent } from 'react';
import { Button, Field, Input, Modal, Textarea } from '@mekong/ui';
import { useCreateCustomer } from '../../features/sales/hooks/use-customers';
import { SalesApiError } from '../../features/sales/services/sales-api';
import type { CustomerResponse } from '../../features/sales/types';

function creationError(error: unknown) {
  if (error instanceof SalesApiError) {
    if (error.code === 'CUSTOMER_CONFLICT' || error.status === 409) {
      return 'Số điện thoại này đã tồn tại trong hệ thống. Vui lòng kiểm tra lại thông tin.';
    }
    if (error.status === 400) return 'Thông tin khách hàng chưa hợp lệ. Vui lòng kiểm tra các trường đã nhập.';
    if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    if (error.status === 403) return 'Tài khoản này không có quyền tạo khách hàng.';
  }
  return 'Chưa xác nhận được kết quả lưu. Hãy kiểm tra danh sách theo số điện thoại trước khi gửi lại.';
}

export function CustomerCreateDialog({ onClose, onCreated }: {
  onClose: () => void;
  onCreated: (customer: CustomerResponse) => void;
}) {
  const formId = useId();
  const mutation = useCreateCustomer();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const submitting = useRef(false);

  function close() {
    if (!submitting.current) onClose();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const normalizedName = fullName.trim();
    const normalizedPhone = phone.replace(/\s/g, '');
    if (!normalizedName) {
      setError('Vui lòng nhập họ và tên khách hàng.');
      return;
    }
    if (!/^\+?[0-9]{9,15}$/.test(normalizedPhone)) {
      setError('Số điện thoại phải có 9–15 chữ số, có thể bắt đầu bằng dấu +.');
      return;
    }

    setError('');
    submitting.current = true;
    mutation.mutate({
      fullName: normalizedName,
      phone: normalizedPhone,
      ...(email.trim() ? { email: email.trim() } : {}),
      ...(address.trim() ? { address: address.trim() } : {}),
    }, {
      onSuccess: onCreated,
      onError: (failure) => setError(creationError(failure)),
      onSettled: () => { submitting.current = false; },
    });
  }

  return (
    <Modal open title="Tạo khách hàng" onClose={close} footer={
      <>
        <Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>Hủy</Button>
        <Button type="submit" form={formId} disabled={mutation.isPending}>
          {mutation.isPending ? 'Đang lưu…' : 'Lưu khách hàng'}
        </Button>
      </>
    }>
      <form id={formId} onSubmit={submit}>
        <fieldset disabled={mutation.isPending} className="space-y-3">
          <Field label="Họ và tên">
            <Input required autoFocus autoComplete="name" maxLength={160} value={fullName}
              onChange={(event) => setFullName(event.target.value)} />
          </Field>
          <Field label="Số điện thoại">
            <Input required type="tel" autoComplete="tel" maxLength={20} value={phone}
              onChange={(event) => setPhone(event.target.value)} />
          </Field>
          <Field label="Email">
            <Input type="email" autoComplete="email" maxLength={128} value={email}
              onChange={(event) => setEmail(event.target.value)} />
          </Field>
          <Field label="Địa chỉ">
            <Textarea autoComplete="street-address" maxLength={500} value={address}
              onChange={(event) => setAddress(event.target.value)} />
          </Field>
        </fieldset>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  );
}
